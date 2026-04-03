import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const EXEC_TIMEOUT_MS = 30_000;
const MAX_BUFFER = 10 * 1024 * 1024; // 10 MB

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export async function execGit(
  cwd: string,
  args: string[],
): Promise<ExecResult> {
  try {
    const { stdout, stderr } = await execFileAsync('git', args, {
      cwd,
      timeout: EXEC_TIMEOUT_MS,
      maxBuffer: MAX_BUFFER,
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 'Steward',
        GIT_AUTHOR_EMAIL: 'steward@local',
        GIT_COMMITTER_NAME: 'Steward',
        GIT_COMMITTER_EMAIL: 'steward@local',
      },
    });
    return { stdout, stderr, exitCode: 0 };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number };
    if (e.stdout !== undefined) {
      return { stdout: e.stdout ?? '', stderr: e.stderr ?? '', exitCode: e.code ?? 1 };
    }
    throw err;
  }
}

export async function execCommand(
  cwd: string,
  command: string,
  args: string[] = [],
  timeoutMs: number = EXEC_TIMEOUT_MS,
): Promise<ExecResult> {
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: MAX_BUFFER,
      env: { ...process.env, CI: 'true', FORCE_COLOR: '0' },
    });
    return { stdout, stderr, exitCode: 0 };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number };
    if (e.stdout !== undefined) {
      return { stdout: e.stdout ?? '', stderr: e.stderr ?? '', exitCode: e.code ?? 1 };
    }
    throw err;
  }
}

export async function execShellCommand(
  cwd: string,
  fullCommand: string,
  timeoutMs: number = EXEC_TIMEOUT_MS,
): Promise<ExecResult> {
  const { exec } = await import('node:child_process');
  const { promisify: p } = await import('node:util');
  const execAsync = p(exec);
  try {
    const { stdout, stderr } = await execAsync(fullCommand, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: MAX_BUFFER,
      env: { ...process.env, CI: 'true', FORCE_COLOR: '0' },
    });
    return { stdout, stderr, exitCode: 0 };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number };
    if (e.stdout !== undefined) {
      return { stdout: e.stdout ?? '', stderr: e.stderr ?? '', exitCode: e.code ?? 1 };
    }
    throw err;
  }
}

export async function isGitRepo(dir: string): Promise<boolean> {
  try {
    const { exitCode } = await execGit(dir, ['rev-parse', '--is-inside-work-tree']);
    return exitCode === 0;
  } catch {
    return false;
  }
}
