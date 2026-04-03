import type {
  EngineOptions,
  EngineCallbacks,
  TaskResult,
  Plan,
  Step,
  Checkpoint,
  CompletionReason,
  PlanGenerationOutcome,
} from '@steward/shared';
import { scanRepo } from '../repo/scanner.js';
import { buildPlanContext, generatePlan, rebuildContext, MAX_PLAN_REVISIONS } from '../plan/planner.js';
import { createWorktree, removeWorktree, getDiffRange, getChangedFilesRange, resetToCommit } from '../git/worktree.js';
import { createCheckpointStore, createCheckpoint } from '../checkpoint/manager.js';
import { generateAndApplyEdits, type EditResult } from '../exec/editor.js';
import { runChecks, overallStatus } from '../verify/runner.js';
import { invokeCapability } from '../capability/invoker.js';
import type { InvocationContext, TaskPhase } from '../capability/types.js';
import { classifyTaskMode } from './mode-router.js';
import { buildReadOnlyContext, generateReadOnlyResponse, ReadOnlyUntrustedError } from '../read-only/responder.js';
import { generateTaskSummary } from '../summary/generator.js';

const MAX_EDIT_RETRIES = 1;

export async function runTask(
  options: EngineOptions,
  callbacks: EngineCallbacks,
): Promise<TaskResult> {
  const taskId = crypto.randomUUID();

  const classification = classifyTaskMode(options.taskDescription);
  process.stderr.write(`[steward] mode-classification: ${JSON.stringify({
    mode: classification.classifiedMode,
    readSignals: classification.readSignals.matched,
    changeSignals: classification.changeSignals.matched,
  })}\n`);

  if (classification.classifiedMode === 'read_only') {
    const readOnlyCapCtx: InvocationContext = {
      taskId,
      runId: taskId,
      stepId: null,
      phase: 'scanning',
      repoRoot: options.repoPath,
      worktreePath: null,
      approvedFiles: [],
      allowedCommands: [],
    };
    try {
      const scan = await invokeCapability(
        readOnlyCapCtx, 'repo.read_file', options.repoPath,
        () => scanRepo(options.repoPath),
      );
      const context = buildReadOnlyContext(scan, options);
      const response = await generateReadOnlyResponse(taskId, context);
      callbacks.onReadOnlyResponse?.(response);
      return {
        taskId,
        status: 'completed',
        mode: 'read_only',
        plan: null,
        checkpoints: [],
        branch: null,
        summary: response.answer.slice(0, 200),
        testStatus: null,
        completionReason: 'read_only_answered',
        readOnlyResponse: response,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);

      if (err instanceof ReadOnlyUntrustedError) {
        callbacks.onError({ phase: 'read_only', message, recoverable: false });
        return {
          taskId,
          status: 'failed',
          mode: 'read_only',
          plan: null,
          checkpoints: [],
          branch: null,
          summary: 'Steward could not generate a read-only response within safety boundaries. The model repeatedly suggested code changes instead of answering the question.',
          testStatus: null,
          completionReason: 'read_only_untrusted',
        };
      }

      callbacks.onError({ phase: 'read_only', message, recoverable: false });
      return {
        taskId,
        status: 'failed',
        mode: 'read_only',
        plan: null,
        checkpoints: [],
        branch: null,
        summary: `Read-only response failed: ${message}`,
        testStatus: null,
        completionReason: 'execution_failed',
      };
    }
  }

  const runId = crypto.randomUUID();
  let currentPhase: TaskPhase = 'scanning';

  function capCtx(stepId: string | null = null, worktreePath: string | null = null, plan: Plan | null = null): InvocationContext {
    return {
      taskId,
      runId,
      stepId,
      phase: currentPhase,
      repoRoot: options.repoPath,
      worktreePath,
      approvedFiles: plan?.affectedFiles ?? [],
      allowedCommands: plan?.checks.map(c => c.command) ?? [],
    };
  }

  const scan = await invokeCapability(
    capCtx(), 'repo.read_file', options.repoPath,
    () => scanRepo(options.repoPath),
  );

  currentPhase = 'planning';
  const originalContext = buildPlanContext(scan, options);
  let planContext = originalContext;
  const revisionHistory: Array<{ at: string; note: string }> = [];
  let plan: Plan | undefined;

  for (let revision = 0; revision <= MAX_PLAN_REVISIONS; revision++) {
    let outcome: PlanGenerationOutcome;
    try {
      outcome = await generatePlan(taskId, planContext);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      callbacks.onError({ phase: 'planning', message, recoverable: false });
      return {
        taskId,
        status: 'failed',
        mode: 'change',
        plan: null,
        checkpoints: [],
        branch: null,
        summary: `Planning failed: ${message}`,
        testStatus: null,
        completionReason: 'plan_failed',
        planRevisionHistory: revisionHistory.length > 0 ? revisionHistory : undefined,
      };
    }

    if (outcome.kind === 'refused') {
      return {
        taskId,
        status: 'failed',
        mode: 'change',
        plan: null,
        checkpoints: [],
        branch: null,
        summary: outcome.refusal.message,
        testStatus: null,
        completionReason: 'engine_refused',
        refusal: outcome.refusal,
        planRevisionHistory: revisionHistory.length > 0 ? revisionHistory : undefined,
      };
    }

    plan = outcome.plan;
    const decision = await callbacks.onPlanReady(plan);

    if (decision === 'approve') {
      plan.status = 'approved';
      break;
    }

    if (decision === 'reject') {
      return {
        taskId,
        status: 'failed',
        mode: 'change',
        plan,
        checkpoints: [],
        branch: null,
        summary: 'Plan rejected by user.',
        testStatus: null,
        completionReason: 'plan_rejected',
        planRevisionHistory: revisionHistory.length > 0 ? revisionHistory : undefined,
      };
    }

    if (typeof decision === 'object' && 'revise' in decision) {
      if (revision === MAX_PLAN_REVISIONS) {
        return {
          taskId,
          status: 'failed',
          mode: 'change',
          plan,
          checkpoints: [],
          branch: null,
          summary: `Plan could not be refined within ${MAX_PLAN_REVISIONS} revision(s). Consider breaking this into smaller tasks.`,
          testStatus: null,
          completionReason: 'plan_revision_limit',
          planRevisionHistory: revisionHistory,
        };
      }
      revisionHistory.push({ at: new Date().toISOString(), note: decision.revise });
      planContext = rebuildContext(originalContext, revisionHistory);
      process.stderr.write(`[steward] plan revision ${revision + 1}: "${decision.revise}"\n`);
      continue;
    }
  }

  if (!plan || plan.status !== 'approved') {
    return {
      taskId,
      status: 'failed',
      mode: 'change',
      plan: plan ?? null,
      checkpoints: [],
      branch: null,
      summary: 'Plan not approved.',
      testStatus: null,
      completionReason: 'plan_rejected',
    };
  }

  const revisionTrail = revisionHistory.length > 0 ? revisionHistory : undefined;
  const formatTestStatus = (status: 'pass' | 'fail' | 'not_run') => (
    status === 'not_run' ? 'not run' : status
  );

  currentPhase = 'approved';

  let worktreeInfo;
  try {
    worktreeInfo = await createWorktree(options.repoPath, taskId);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    callbacks.onError({ phase: 'worktree', message, recoverable: false });
    return {
      taskId,
      status: 'failed',
      mode: 'change',
      plan,
      checkpoints: [],
      branch: null,
      summary: `Worktree creation failed: ${message}`,
      testStatus: null,
      completionReason: 'execution_failed',
      planRevisionHistory: revisionTrail,
    };
  }

  const { worktreePath, branch, repoPath: gitRoot } = worktreeInfo;
  const checkpointStore = createCheckpointStore();

  currentPhase = 'executing';

  try {
    const preCheckpoint = await invokeCapability(
      capCtx(null, worktreePath, plan), 'git.checkpoint.create', worktreePath,
      () => createCheckpoint(checkpointStore, runId, worktreePath, 'pre_edit', 'Before any edits'),
    );
    callbacks.onCheckpoint(preCheckpoint);

    const editStep: Step = {
      id: crypto.randomUUID(),
      runId,
      index: 0,
      type: 'edit',
      description: plan.approach,
      status: 'running',
      durationMs: null,
      route: 'llm',
      createdAt: new Date().toISOString(),
    };

    const editStart = Date.now();
    let editResults: EditResult[] | undefined;
    let lastEditError = '';

    for (let attempt = 0; attempt <= MAX_EDIT_RETRIES; attempt++) {
      if (attempt > 0) {
        await resetToCommit(worktreePath, preCheckpoint.gitCommitHash);
        callbacks.onError({
          phase: 'editing',
          message: `Edit attempt ${attempt} failed: ${lastEditError}. Retrying...`,
          recoverable: true,
        });
      }

      try {
        const retryHint = attempt > 0 ? lastEditError : undefined;
        editResults = await invokeCapability(
          capCtx(editStep.id, worktreePath, plan), 'file.edit', worktreePath,
          () => generateAndApplyEdits(plan, worktreePath, scan, retryHint),
        );
      } catch (err) {
        lastEditError = err instanceof Error ? err.message : String(err);
        editResults = undefined;
        continue;
      }

      const allApplied = editResults.every(r => r.applied);
      if (allApplied) break;

      const failedEdits = editResults.filter(r => !r.applied);
      lastEditError = failedEdits.map(r => r.error).join('; ');
      editResults = undefined;
    }

    editStep.durationMs = Date.now() - editStart;

    if (!editResults || !editResults.every(r => r.applied)) {
      editStep.status = 'failed';
      callbacks.onStepComplete(editStep);
      callbacks.onError({ phase: 'editing', message: lastEditError, recoverable: false });

      await resetToCommit(worktreePath, preCheckpoint.gitCommitHash);
      await cleanupWorktree(gitRoot, worktreePath);
      return {
        taskId,
        status: 'failed',
        mode: 'change',
        plan,
        checkpoints: checkpointStore.checkpoints,
        branch,
        summary: `Edit application failed after retries: ${lastEditError}`,
        testStatus: null,
        completionReason: 'execution_failed',
        planRevisionHistory: revisionTrail,
      };
    }

    editStep.status = 'completed';
    callbacks.onStepComplete(editStep);

    const editSummary = `Applied ${editResults.length} edit(s) to ${new Set(editResults.map(r => r.filePath)).size} file(s)`;
    const postCheckpoint = await invokeCapability(
      capCtx(editStep.id, worktreePath, plan), 'git.checkpoint.create', worktreePath,
      () => createCheckpoint(checkpointStore, runId, worktreePath, 'post_edit', editSummary),
    );
    callbacks.onCheckpoint(postCheckpoint);

    let verifyResults;
    if (plan.checks.length > 0) {
      const verifyStep: Step = {
        id: crypto.randomUUID(),
        runId,
        index: 1,
        type: 'verify',
        description: plan.checks.map(c => c.command).join(' && '),
        status: 'running',
        durationMs: null,
        route: 'deterministic',
        createdAt: new Date().toISOString(),
      };

      const verifyStart = Date.now();
      verifyResults = await invokeCapability(
        capCtx(verifyStep.id, worktreePath, plan), 'exec.test',
        plan.checks.map(c => c.command).join(' && '),
        () => runChecks(worktreePath, plan.checks),
      );
      verifyStep.durationMs = Date.now() - verifyStart;

      const testResult = overallStatus(verifyResults);
      verifyStep.status = testResult === 'pass' ? 'completed' : 'failed';
      callbacks.onStepComplete(verifyStep);
    }

    const testStatus = verifyResults ? overallStatus(verifyResults) : 'not_run';

    const finalSummary = `Task complete — tests: ${formatTestStatus(testStatus)}`;
    const finalCheckpoint = await invokeCapability(
      capCtx(null, worktreePath, plan), 'git.checkpoint.create', worktreePath,
      () => createCheckpoint(checkpointStore, runId, worktreePath, 'final', finalSummary, testStatus),
    );
    callbacks.onCheckpoint(finalCheckpoint);

    currentPhase = 'reviewing';
    const preHash = checkpointStore.checkpoints[0]?.gitCommitHash ?? 'HEAD';
    const diff = await getDiffRange(worktreePath, preHash);
    const changedFiles = await getChangedFilesRange(worktreePath, preHash);
    const testOutput = verifyResults
      ? verifyResults.map(r => `$ ${r.command} → ${r.status} (${r.durationMs}ms)\n${r.stdout}\n${r.stderr}`).join('\n\n')
      : '(no tests run)';

    const reviewResult = await callbacks.onReviewReady({
      diff,
      rationale: `Diagnosis: ${plan.diagnosis}\nApproach: ${plan.approach}`,
      testStatus,
      testOutput,
      changedFiles,
      checkpoints: checkpointStore.checkpoints,
    });

    function acceptReason(): CompletionReason {
      if (testStatus === 'pass') return 'accepted_verified';
      if (testStatus === 'fail') return 'accepted_tests_failed';
      return 'accepted_unverified';
    }

    if (reviewResult === 'accept') {
      const summary = await generateTaskSummary(plan, diff, changedFiles, testStatus, testOutput, branch);
      await cleanupWorktree(gitRoot, worktreePath);
      return {
        taskId,
        status: 'completed',
        mode: 'change',
        plan,
        checkpoints: checkpointStore.checkpoints,
        branch,
        summary,
        testStatus,
        completionReason: acceptReason(),
        planRevisionHistory: revisionTrail,
      };
    }

    if (reviewResult === 'stop') {
      return {
        taskId,
        status: 'stopped',
        mode: 'change',
        plan,
        checkpoints: checkpointStore.checkpoints,
        branch,
        summary: `Task stopped by user. Work preserved on branch: ${branch}`,
        testStatus,
        completionReason: 'stopped_by_user',
        planRevisionHistory: revisionTrail,
      };
    }

    if (typeof reviewResult === 'object' && 'rollback' in reviewResult) {
      const targetCheckpoint = checkpointStore.checkpoints.find(
        (_, i) => String(i) === reviewResult.rollback,
      ) ?? checkpointStore.checkpoints[0];

      if (targetCheckpoint) {
        await invokeCapability(
          capCtx(null, worktreePath, plan), 'git.rollback', targetCheckpoint.gitCommitHash,
          () => resetToCommit(worktreePath, targetCheckpoint.gitCommitHash),
        );
      }

      await cleanupWorktree(gitRoot, worktreePath);
      return {
        taskId,
        status: 'stopped',
        mode: 'change',
        plan,
        checkpoints: checkpointStore.checkpoints,
        branch,
        summary: `Rolled back to checkpoint ${targetCheckpoint?.index ?? 0}. All changes reverted.`,
        testStatus: null,
        completionReason: 'rolled_back',
        planRevisionHistory: revisionTrail,
      };
    }

    const fallthroughSummary = await generateTaskSummary(plan, diff, changedFiles, testStatus, testOutput, branch);
    await cleanupWorktree(gitRoot, worktreePath);
    return {
      taskId,
      status: 'completed',
      mode: 'change',
      plan,
      checkpoints: checkpointStore.checkpoints,
      branch,
      summary: fallthroughSummary,
      testStatus,
      completionReason: acceptReason(),
      planRevisionHistory: revisionTrail,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    callbacks.onError({ phase: 'execution', message, recoverable: false });
    await cleanupWorktree(gitRoot, worktreePath);
    return {
      taskId,
      status: 'failed',
      mode: 'change',
      plan,
      checkpoints: checkpointStore.checkpoints,
      branch,
      summary: `Execution failed: ${message}`,
      testStatus: null,
      completionReason: 'execution_failed',
      planRevisionHistory: revisionTrail,
    };
  }
}

async function cleanupWorktree(repoPath: string, worktreePath: string): Promise<void> {
  try {
    await removeWorktree(repoPath, worktreePath);
  } catch (err) {
    process.stderr.write(`[steward] worktree cleanup warning: ${err instanceof Error ? err.message : String(err)}\n`);
  }
}
