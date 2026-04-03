import type { PlannedCheck, TestStatus } from '@steward/shared';
import { execShellCommand } from '../git/shell.js';

export interface VerifyResult {
  command: string;
  description: string;
  status: TestStatus;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
}

const VERIFY_TIMEOUT_MS = 60_000;

export async function runChecks(
  worktreePath: string,
  checks: PlannedCheck[],
): Promise<VerifyResult[]> {
  const results: VerifyResult[] = [];

  for (const check of checks) {
    const result = await runSingleCheck(worktreePath, check);
    results.push(result);

    if (result.status === 'fail') {
      break;
    }
  }

  return results;
}

async function runSingleCheck(
  worktreePath: string,
  check: PlannedCheck,
): Promise<VerifyResult> {
  const start = Date.now();

  try {
    const { stdout, stderr, exitCode } = await execShellCommand(
      worktreePath,
      check.command,
      VERIFY_TIMEOUT_MS,
    );

    return {
      command: check.command,
      description: check.description,
      status: exitCode === 0 ? 'pass' : 'fail',
      exitCode,
      stdout: truncateOutput(stdout),
      stderr: truncateOutput(stderr),
      durationMs: Date.now() - start,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      command: check.command,
      description: check.description,
      status: 'fail',
      exitCode: -1,
      stdout: '',
      stderr: truncateOutput(message),
      durationMs: Date.now() - start,
    };
  }
}

function truncateOutput(text: string, maxLength: number = 5000): string {
  if (text.length <= maxLength) return text;
  const half = Math.floor(maxLength / 2) - 20;
  return text.slice(0, half) + '\n\n... [truncated] ...\n\n' + text.slice(-half);
}

export function overallStatus(results: VerifyResult[]): TestStatus {
  if (results.length === 0) return 'not_run';
  return results.every(r => r.status === 'pass') ? 'pass' : 'fail';
}
