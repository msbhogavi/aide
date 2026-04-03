import type {
  TaskStatus,
  PlanStatus,
  RunStatus,
  StepType,
  StepStatus,
  StepRoute,
  CheckpointTrigger,
  TestStatus,
  RiskLevel,
  TaskInputType,
  ArtifactType,
  EngineRefusalCode,
  PlanDecision,
  ReviewDecision,
} from './enums.js';

// --- Core domain objects ---

export interface Repo {
  id: string;
  rootPath: string;
  name: string;
  createdAt: string;
  lastTaskAt: string | null;
}

export interface Memory {
  id: string;
  repoId: string;
  profile: RepoProfile;
  updatedAt: string;
  confidence: number;
}

export interface RepoProfile {
  structure: Record<string, string>;
  languages: Record<string, { files: number; lines: number }>;
  frameworks: string[];
  testPatterns: TestPattern[];
  conventions: string[];
  dependencies: Record<string, string>;
}

export interface TestPattern {
  runner: string;
  command: string;
  filePattern: string;
  directory: string;
}

export interface TaskInput {
  type: TaskInputType;
  description: string;
  filePaths?: string[];
  command?: string;
}

export interface Task {
  id: string;
  repoId: string;
  input: TaskInput;
  constraints: string[];
  status: TaskStatus;
  riskLevel: RiskLevel | null;
  createdAt: string;
  completedAt: string | null;
}

export interface PlannedCheck {
  command: string;
  description: string;
}

export interface PlannedStep {
  description: string;
  type: StepType;
  targetFiles?: string[];
}

export interface PlanWarning {
  code: 'file_not_found' | 'file_corrected' | 'risk_escalated' | 'ungrounded_reference' | 'no_test_command';
  message: string;
  field: string;
  original?: string;
  corrected?: string;
}

export interface Plan {
  id: string;
  taskId: string;
  diagnosis: string;
  approach: string;
  affectedFiles: string[];
  checks: PlannedCheck[];
  riskLevel: RiskLevel;
  scope: 'small' | 'medium' | 'large';
  status: PlanStatus;
  steps: PlannedStep[];
  createdAt: string;
  warnings: PlanWarning[];
  scopeWarning: string | null;
}

export interface Run {
  id: string;
  taskId: string;
  planId: string;
  worktreePath: string;
  branch: string;
  status: RunStatus;
  startedAt: string;
  endedAt: string | null;
  promptTokens: number;
  completionTokens: number;
}

export interface Step {
  id: string;
  runId: string;
  index: number;
  type: StepType;
  description: string;
  status: StepStatus;
  durationMs: number | null;
  route: StepRoute;
  createdAt: string;
}

export interface Checkpoint {
  id: string;
  runId: string;
  index: number;
  gitCommitHash: string;
  trigger: CheckpointTrigger;
  summary: string;
  changedFiles: string[];
  testStatus: TestStatus | null;
  createdAt: string;
}

export interface Artifact {
  id: string;
  stepId: string;
  type: ArtifactType;
  content: string;
  filePath: string | null;
  createdAt: string;
}

// --- Engine interface (CLI ↔ Engine contract) ---

export interface EngineOptions {
  repoPath: string;
  taskDescription: string;
  constraints?: string[];
  filePaths?: string[];
  command?: string;
  autoApprove?: boolean;
}

export interface ReviewSummary {
  diff: string;
  rationale: string;
  testStatus: TestStatus;
  testOutput: string;
  changedFiles: string[];
  checkpoints: Checkpoint[];
}

export interface EngineError {
  phase: string;
  message: string;
  recoverable: boolean;
}

export interface EngineRefusal {
  code: EngineRefusalCode;
  message: string;
  signals?: string[];
}

export interface RefusalSignalSnapshot {
  affectedFilesAfterValidation: number;
  removedFileCount: number;
  riskLevel: RiskLevel;
  checksCount: number;
  scopeWarning: boolean;
}

export interface RefusalPredicateOutcomes {
  targets_nonexistent_code: boolean;
  high_risk_without_verification: boolean;
}

export interface RefusalEvaluation {
  refused: boolean;
  refusal: EngineRefusal | null;
  nearMiss: boolean;
  predicates: RefusalPredicateOutcomes;
  snapshot: RefusalSignalSnapshot;
}

export type PlanGenerationOutcome =
  | { kind: 'plan'; plan: Plan; evaluation: RefusalEvaluation }
  | { kind: 'refused'; refusal: EngineRefusal; evaluation: RefusalEvaluation };

export type TaskMode = 'read_only' | 'change';

export type CompletionReason =
  | 'accepted_verified'
  | 'accepted_unverified'
  | 'accepted_tests_failed'
  | 'rolled_back'
  | 'stopped_by_user'
  | 'plan_rejected'
  | 'plan_failed'
  | 'execution_failed'
  | 'engine_refused'
  | 'plan_revision_limit'
  | 'read_only_not_supported'
  | 'read_only_answered'
  | 'read_only_untrusted';

export interface ReadOnlyResponse {
  taskId: string;
  answer: string;
  referencedFiles: string[];
  confidence: 'high' | 'medium' | 'low';
}

export interface TaskResult {
  taskId: string;
  status: TaskStatus;
  mode: TaskMode;
  plan: Plan | null;
  checkpoints: Checkpoint[];
  branch: string | null;
  summary: string | null;
  testStatus: TestStatus | null;
  completionReason: CompletionReason;
  refusal?: EngineRefusal;
  planRevisionHistory?: Array<{ at: string; note: string }>;
  readOnlyResponse?: ReadOnlyResponse;
}

export interface EngineCallbacks {
  onPlanReady: (plan: Plan) => Promise<PlanDecision>;
  onStepComplete: (step: Step) => void;
  onCheckpoint: (checkpoint: Checkpoint) => void;
  onReviewReady: (review: ReviewSummary) => Promise<ReviewDecision>;
  onError: (error: EngineError) => void;
  onReadOnlyResponse?: (response: ReadOnlyResponse) => void;
}

// --- Repo scanner output ---

export interface RepoScanResult {
  rootPath: string;
  name: string;
  structure: Record<string, string>;
  languages: Record<string, { files: number; lines: number }>;
  frameworks: string[];
  testPatterns: TestPattern[];
  dependencies: Record<string, string>;
  totalFiles: number;
  testCommand: string | null;
}
