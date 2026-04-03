export type TaskStatus =
  | 'pending'
  | 'planning'
  | 'awaiting_approval'
  | 'executing'
  | 'reviewing'
  | 'completed'
  | 'failed'
  | 'stopped'
  | 'paused';

export type PlanStatus = 'proposed' | 'approved' | 'rejected' | 'revised';

export type RunStatus = 'running' | 'paused' | 'completed' | 'failed' | 'rolled_back';

export type StepType = 'inspect' | 'edit' | 'verify' | 'adjust';

export type StepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

export type StepRoute = 'llm' | 'deterministic';

export type CheckpointTrigger = 'pre_edit' | 'post_edit' | 'pre_risky_op' | 'final';

export type TestStatus = 'pass' | 'fail' | 'not_run';

export type RiskLevel = 'low' | 'medium' | 'high';

export type TaskInputType = 'test_failure' | 'stack_trace' | 'bug_description' | 'cleanup';

export type ArtifactType = 'diff' | 'test_output' | 'lint_output' | 'rationale' | 'log' | 'error';

export type EngineRefusalCode =
  | 'targets_nonexistent_code'
  | 'high_risk_without_verification'
  | 'ungrounded_greenfield'
  | 'policy_refused';

/**
 * { revise } submits constraints for re-planning. The engine generates
 * a new plan incorporating the constraint text. Capped at MAX_PLAN_REVISIONS.
 * Each revision is a fresh LLM call with accumulated constraints — not
 * conversation continuation.
 */
export type PlanDecision = 'approve' | 'reject' | { revise: string };

export type ReviewDecision = 'accept' | 'stop' | { rollback: string };

export const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  pending:            ['planning', 'failed', 'stopped'],
  planning:           ['awaiting_approval', 'failed', 'stopped'],
  awaiting_approval:  ['executing', 'failed', 'stopped'],
  executing:          ['reviewing', 'failed', 'stopped'],
  reviewing:          ['completed', 'executing', 'planning', 'stopped'],
  completed:          [],
  failed:             [],
  stopped:            [],
  paused:             ['executing', 'stopped'],
};
