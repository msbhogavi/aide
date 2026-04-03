import * as path from 'node:path';
import * as readline from 'node:readline';
import { runTask } from '@steward/engine';
import type { Plan, PlanDecision, ReviewDecision, ReviewSummary, EngineCallbacks } from '@steward/shared';
import { printPlan, printStepProgress, printCheckpoint, printReview, printError, printSuccess, printInfo } from '../output/terminal.js';
import { Spinner } from '../output/spinner.js';

const inputQueue: string[] = [];
let inputReady = false;
let rl: readline.Interface | null = null;

async function initInput(): Promise<void> {
  if (!process.stdin.isTTY) {
    const lines = await readAllStdin();
    inputQueue.push(...lines);
    inputReady = true;
  }
}

function readAllStdin(): Promise<string[]> {
  return new Promise((resolve) => {
    let buf = '';
    process.stdin.setEncoding('utf-8');
    process.stdin.on('data', (chunk) => { buf += chunk; });
    process.stdin.on('end', () => {
      resolve(buf.trim().split('\n').map(l => l.trim()));
    });
  });
}

function ask(prompt: string): Promise<string> {
  if (inputReady && inputQueue.length > 0) {
    const answer = inputQueue.shift()!;
    process.stdout.write(prompt + answer + '\n');
    return Promise.resolve(answer.toLowerCase());
  }

  if (!rl) {
    rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  }

  return new Promise((resolve) => {
    rl!.question(prompt, (answer) => {
      resolve(answer.trim().toLowerCase());
    });
  });
}

export async function commandRun(args: string[]): Promise<void> {
  const taskDescription = args[0];
  if (!taskDescription) {
    console.error('Usage: steward run "<task description>"');
    process.exit(1);
  }

  let repoPath = process.cwd();
  const repoFlagIdx = args.indexOf('--repo');
  if (repoFlagIdx !== -1 && args[repoFlagIdx + 1]) {
    repoPath = path.resolve(args[repoFlagIdx + 1]);
  }

  const constraints: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--constraint' && args[i + 1]) {
      constraints.push(args[i + 1]);
    }
  }

  await initInput();

  const spinner = new Spinner();
  printInfo(`Steward — scanning ${path.basename(repoPath)}...`);
  spinner.start('Scanning repo and generating plan...');

  const callbacks: EngineCallbacks = {
    async onPlanReady(plan: Plan): Promise<PlanDecision> {
      spinner.stop();
      printPlan(plan);
      const choice = await ask('  Your choice (a)pprove / (e)dit constraints / (r)eject: ');
      if (choice === 'a') return 'approve';
      if (choice === 'e') {
        const constraint = await ask('  Constraint: ');
        if (constraint.trim()) {
          spinner.start('Re-planning with constraint...');
          return { revise: constraint.trim() };
        }
        printInfo('Empty constraint — treating as reject.');
        return 'reject';
      }
      return 'reject';
    },

    onStepComplete(step) {
      printStepProgress(step);
    },

    onCheckpoint(checkpoint) {
      printCheckpoint(checkpoint);
    },

    async onReviewReady(review: ReviewSummary): Promise<ReviewDecision> {
      spinner.stop();
      printReview(review);
      const choice = await ask('  Your choice (a/b/s): ');
      if (choice === 'a') return 'accept';
      if (choice === 's') return 'stop';
      if (choice === 'b') return { rollback: '0' };
      return 'accept';
    },

    onError(error) {
      spinner.stop();
      printError(error.phase, error.message);
    },
  };

  const result = await runTask(
    { repoPath, taskDescription, constraints },
    callbacks,
  );

  spinner.stop();
  if (rl) { rl.close(); rl = null; }

  if (result.completionReason === 'read_only_answered' && result.readOnlyResponse) {
    printInfo(result.readOnlyResponse.answer);
    if (result.readOnlyResponse.referencedFiles.length > 0) {
      printInfo('');
      printInfo('Referenced files:');
      for (const f of result.readOnlyResponse.referencedFiles) {
        printInfo(`  ${f}`);
      }
    }
    process.exit(0);
  }

  if (result.completionReason === 'read_only_untrusted') {
    printError('read_only', result.summary ?? 'Steward could not generate a safe read-only response.');
    printInfo('');
    printInfo('The model repeatedly suggested code changes instead of answering your question.');
    printInfo('Try rephrasing your question to be more specific, or use a change task instead.');
    process.exit(1);
  }

  if (result.completionReason === 'read_only_not_supported') {
    printInfo(result.summary ?? 'This looks like a read-only request.');
    printInfo('');
    printInfo('Steward currently supports code modification tasks.');
    printInfo('Try rephrasing as a direct instruction, for example:');
    printInfo('  steward run "Fix the bug in auth"');
    process.exit(0);
  }

  if (result.completionReason === 'engine_refused') {
    printInfo(`Plan blocked: ${result.summary ?? 'Task refused by engine.'}`);
    if (result.refusal?.signals) {
      result.refusal.signals.forEach((s: string) => printInfo(`  \u2022 ${s}`));
    }
    printInfo('Narrow the task or try a different approach.');
    process.exit(1);
  }

  if (result.completionReason === 'plan_revision_limit') {
    printInfo(result.summary ?? 'Plan could not be refined. Consider breaking into smaller tasks.');
    process.exit(1);
  }

  if (result.status === 'failed') {
    printError('task', result.summary ?? 'Task failed.');
    process.exit(1);
  }

  if (result.status === 'stopped') {
    printInfo(result.summary ?? 'Task stopped.');
    process.exit(0);
  }

  printSuccess(result.summary ?? 'Done.');
}
