import * as path from 'node:path';
import { getCapability } from './registry.js';
import type {
  CapabilityName,
  CapabilityInvocation,
  InvocationContext,
  ApprovalClass,
  TaskPhase,
} from './types.js';

const PHASE_GRANTS: Record<ApprovalClass, Set<TaskPhase>> = {
  implicit: new Set(['scanning', 'planning', 'approved', 'executing', 'reviewing']),
  'plan-gated': new Set(['approved', 'executing', 'reviewing']),
  explicit: new Set(['reviewing']),
};

const invocationLog: CapabilityInvocation[] = [];

function checkApproval(approvalClass: ApprovalClass, phase: TaskPhase, capName: CapabilityName): void {
  const allowed = PHASE_GRANTS[approvalClass];
  if (!allowed.has(phase)) {
    throw new Error(
      `Capability "${capName}" (approval: ${approvalClass}) is not allowed during phase "${phase}"`,
    );
  }
}

function checkScope(
  capName: CapabilityName,
  scopeRule: string,
  target: string,
  ctx: InvocationContext,
): void {
  const resolved = path.resolve(target);

  switch (scopeRule) {
    case 'repo_root': {
      const root = path.resolve(ctx.repoRoot);
      if (!resolved.startsWith(root + path.sep) && resolved !== root) {
        throw new Error(`Capability "${capName}" scope violation: target "${target}" is outside repo root`);
      }
      break;
    }
    case 'worktree': {
      if (!ctx.worktreePath) {
        throw new Error(`Capability "${capName}" requires an active worktree`);
      }
      const wt = path.resolve(ctx.worktreePath);
      if (!resolved.startsWith(wt + path.sep) && resolved !== wt) {
        throw new Error(`Capability "${capName}" scope violation: target "${target}" is outside worktree`);
      }
      break;
    }
    case 'allowlist': {
      if (ctx.allowedCommands.length > 0 && !ctx.allowedCommands.some(cmd => target.includes(cmd))) {
        throw new Error(`Capability "${capName}" scope violation: command "${target}" is not in the allowlist`);
      }
      break;
    }
    case 'checkpoints':
      break;
  }
}

export async function invokeCapability<T>(
  ctx: InvocationContext,
  name: CapabilityName,
  target: string,
  fn: () => Promise<T>,
): Promise<T> {
  const cap = getCapability(name);
  const startTime = Date.now();
  const record: CapabilityInvocation = {
    taskId: ctx.taskId,
    runId: ctx.runId,
    stepId: ctx.stepId,
    capability: name,
    target,
    timestamp: new Date().toISOString(),
    durationMs: 0,
    outcome: 'denied',
    error: null,
  };

  try {
    checkApproval(cap.approvalClass, ctx.phase, name);
    checkScope(name, cap.scopeRule, target, ctx);
  } catch (err) {
    record.durationMs = Date.now() - startTime;
    record.error = err instanceof Error ? err.message : String(err);
    invocationLog.push(record);
    throw err;
  }

  try {
    const result = await fn();
    record.durationMs = Date.now() - startTime;
    record.outcome = 'success';
    invocationLog.push(record);
    return result;
  } catch (err) {
    record.durationMs = Date.now() - startTime;
    record.outcome = 'failure';
    record.error = err instanceof Error ? err.message : String(err);
    invocationLog.push(record);
    throw err;
  }
}

export function getInvocationLog(): readonly CapabilityInvocation[] {
  return invocationLog;
}

export function getInvocationLogForTask(taskId: string): CapabilityInvocation[] {
  return invocationLog.filter(i => i.taskId === taskId);
}

export function clearInvocationLog(): void {
  invocationLog.length = 0;
}
