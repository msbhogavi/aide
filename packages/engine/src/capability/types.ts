export type CapabilityName =
  | 'repo.read_file'
  | 'repo.search'
  | 'exec.command'
  | 'exec.test'
  | 'file.edit'
  | 'git.checkpoint.create'
  | 'git.rollback';

export type ApprovalClass =
  | 'implicit'
  | 'plan-gated'
  | 'explicit';

export type TaskPhase =
  | 'scanning'
  | 'planning'
  | 'approved'
  | 'executing'
  | 'reviewing';

export interface CapabilityDefinition {
  name: CapabilityName;
  purpose: string;
  approvalClass: ApprovalClass;
  scopeRule: 'repo_root' | 'worktree' | 'allowlist' | 'checkpoints';
  rollbackBehavior: string | null;
}

export interface CapabilityInvocation {
  taskId: string;
  runId: string;
  stepId: string | null;
  capability: CapabilityName;
  target: string;
  timestamp: string;
  durationMs: number;
  outcome: 'success' | 'failure' | 'denied';
  error: string | null;
}

export interface InvocationContext {
  taskId: string;
  runId: string;
  stepId: string | null;
  phase: TaskPhase;
  repoRoot: string;
  worktreePath: string | null;
  approvedFiles: string[];
  allowedCommands: string[];
}
