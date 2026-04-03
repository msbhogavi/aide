import * as path from 'node:path';
import * as fs from 'node:fs';
import { execGit, isGitRepo, execCommand } from './shell.js';
import type { RepoScanResult } from '@steward/shared';

const WORKTREE_DIR = '.steward-worktrees';

export interface WorktreeInfo {
  worktreePath: string;
  branch: string;
  baseBranch: string;
  repoPath: string;
}

export async function ensureGitRepo(repoPath: string): Promise<string> {
  const absolutePath = path.resolve(repoPath);

  if (await isGitRepo(absolutePath)) {
    const { stdout } = await execGit(absolutePath, ['rev-parse', '--show-toplevel']);
    return stdout.trim();
  }

  await execGit(absolutePath, ['init']);

  const gitignorePath = path.join(absolutePath, '.gitignore');
  if (!fs.existsSync(gitignorePath)) {
    fs.writeFileSync(gitignorePath, 'node_modules/\n.steward-worktrees/\n', 'utf-8');
  }

  await execGit(absolutePath, ['add', '.']);
  await execGit(absolutePath, ['commit', '-m', 'Initial commit (auto-created by Steward)']);
  return absolutePath;
}

export async function createWorktree(
  repoPath: string,
  taskId: string,
  scan?: RepoScanResult,
): Promise<WorktreeInfo> {
  const gitRoot = await ensureGitRepo(repoPath);

  const { stdout: headRef } = await execGit(gitRoot, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const baseBranch = headRef.trim() || 'main';

  const branch = `steward/${taskId.slice(0, 8)}`;
  const worktreeBase = path.join(gitRoot, WORKTREE_DIR);
  const worktreePath = path.join(worktreeBase, taskId.slice(0, 8));

  fs.mkdirSync(worktreeBase, { recursive: true });

  if (fs.existsSync(worktreePath)) {
    await removeWorktree(gitRoot, worktreePath);
  }

  await execGit(gitRoot, ['worktree', 'add', '-b', branch, worktreePath, baseBranch]);

  // Symlink node_modules into worktree if the source repo has them
  const srcNodeModules = path.join(gitRoot, 'node_modules');
  const dstNodeModules = path.join(worktreePath, 'node_modules');
  if (fs.existsSync(srcNodeModules) && !fs.existsSync(dstNodeModules)) {
    fs.symlinkSync(srcNodeModules, dstNodeModules, 'junction');
  }

  return { worktreePath, branch, baseBranch, repoPath: gitRoot };
}

export async function removeWorktree(
  repoPath: string,
  worktreePath: string,
): Promise<void> {
  // Delete the directory directly — more reliable than git worktree remove
  // which can fail on symlinks and untracked content
  if (fs.existsSync(worktreePath)) {
    fs.rmSync(worktreePath, { recursive: true, force: true });
  }
  // Tell git the worktree is gone
  await execGit(repoPath, ['worktree', 'prune']);
}

export async function getChangedFiles(worktreePath: string): Promise<string[]> {
  const { stdout } = await execGit(worktreePath, ['diff', '--name-only', 'HEAD']);
  return stdout.trim().split('\n').filter(Boolean);
}

export async function getDiff(worktreePath: string): Promise<string> {
  const { stdout } = await execGit(worktreePath, ['diff', 'HEAD']);
  return stdout;
}

export async function getDiffRange(worktreePath: string, fromHash: string): Promise<string> {
  const { stdout } = await execGit(worktreePath, ['diff', fromHash, 'HEAD']);
  return stdout;
}

export async function getChangedFilesRange(worktreePath: string, fromHash: string): Promise<string[]> {
  const { stdout } = await execGit(worktreePath, ['diff', '--name-only', fromHash, 'HEAD']);
  return stdout.trim().split('\n').filter(Boolean);
}

export async function commitAll(
  worktreePath: string,
  message: string,
): Promise<string> {
  await execGit(worktreePath, ['add', '-A']);

  const { stdout: statusOut } = await execGit(worktreePath, ['status', '--porcelain']);
  if (!statusOut.trim()) {
    const { stdout: hashOut } = await execGit(worktreePath, ['rev-parse', 'HEAD']);
    return hashOut.trim();
  }

  await execGit(worktreePath, ['commit', '-m', message]);
  const { stdout: hashOut } = await execGit(worktreePath, ['rev-parse', 'HEAD']);
  return hashOut.trim();
}

export async function resetToCommit(
  worktreePath: string,
  commitHash: string,
): Promise<void> {
  await execGit(worktreePath, ['reset', '--hard', commitHash]);
}
