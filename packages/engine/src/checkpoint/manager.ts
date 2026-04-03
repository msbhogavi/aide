import type { Checkpoint, CheckpointTrigger, TestStatus } from '@steward/shared';
import { commitAll, getChangedFiles } from '../git/worktree.js';

export interface CheckpointStore {
  checkpoints: Checkpoint[];
}

export function createCheckpointStore(): CheckpointStore {
  return { checkpoints: [] };
}

export async function createCheckpoint(
  store: CheckpointStore,
  runId: string,
  worktreePath: string,
  trigger: CheckpointTrigger,
  summary: string,
  testStatus: TestStatus | null = null,
): Promise<Checkpoint> {
  const index = store.checkpoints.length;
  const changedFiles = await getChangedFiles(worktreePath);

  const commitMessage = `[steward] checkpoint ${index}: ${summary}`;
  const gitCommitHash = await commitAll(worktreePath, commitMessage);

  const checkpoint: Checkpoint = {
    id: crypto.randomUUID(),
    runId,
    index,
    gitCommitHash,
    trigger,
    summary,
    changedFiles,
    testStatus,
    createdAt: new Date().toISOString(),
  };

  store.checkpoints.push(checkpoint);
  return checkpoint;
}

export function getLastCheckpoint(store: CheckpointStore): Checkpoint | null {
  return store.checkpoints.length > 0
    ? store.checkpoints[store.checkpoints.length - 1]
    : null;
}
