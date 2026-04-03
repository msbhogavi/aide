# Milestone 0-1 Engineering Breakdown

Date: 2026-04-01

## Purpose

What gets built in weeks 1-5. Package structure, database schema, state machines, command flow, and ticket-sized work items with acceptance criteria and dependencies.

This is not architecture. The architecture exists. This is the build list.

---

## Package Structure

Monorepo with npm workspaces. Three packages active in M0-M1 (UI and VS Code are M2+).

```
steward/
├── packages/
│   ├── cli/                        # Entry point
│   │   ├── src/
│   │   │   ├── index.ts            # Main: parse args, start engine, dispatch command
│   │   │   ├── commands/
│   │   │   │   ├── run.ts          # steward run "<task>"
│   │   │   │   ├── init.ts         # steward init (repo profiling)
│   │   │   │   └── status.ts       # steward status
│   │   │   └── output/
│   │   │       ├── terminal.ts     # Formatting: plan display, progress, review
│   │   │       └── spinner.ts      # Activity indicators
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── engine/                     # Core logic
│   │   ├── src/
│   │   │   ├── index.ts            # Engine entry: receives task, runs loop
│   │   │   ├── task/
│   │   │   │   └── task-manager.ts # Create task, manage lifecycle
│   │   │   ├── repo/
│   │   │   │   ├── scanner.ts      # Directory tree, language detection
│   │   │   │   ├── profiler.ts     # Full profile generation (M3, stub for M0)
│   │   │   │   └── context.ts      # Build LLM context from repo + task
│   │   │   ├── plan/
│   │   │   │   ├── planner.ts      # Send context to LLM, parse structured plan
│   │   │   │   └── risk.ts         # Heuristic governance level
│   │   │   ├── exec/
│   │   │   │   ├── executor.ts     # Step-by-step execution loop
│   │   │   │   ├── edit.ts         # Apply LLM-proposed code edits to files
│   │   │   │   └── retry.ts        # One-shot adjust on verification failure
│   │   │   ├── verify/
│   │   │   │   └── verifier.ts     # Run test/lint commands, capture output
│   │   │   ├── checkpoint/
│   │   │   │   └── checkpoint.ts   # Git commit + SQLite record + rollback
│   │   │   ├── git/
│   │   │   │   └── worktree.ts     # Create, cleanup, branch ops
│   │   │   ├── tools/
│   │   │   │   ├── ripgrep.ts      # Code search wrapper
│   │   │   │   ├── git-ops.ts      # Blame, diff, log wrappers
│   │   │   │   └── shell.ts        # Generic command execution with capture
│   │   │   ├── llm/
│   │   │   │   ├── client.ts       # API call to Anthropic/OpenAI
│   │   │   │   ├── router.ts       # Operation → model selection
│   │   │   │   ├── prompts/
│   │   │   │   │   ├── plan.ts     # Planning prompt template
│   │   │   │   │   ├── edit.ts     # Edit prompt template
│   │   │   │   │   └── rationale.ts # Rationale generation prompt
│   │   │   │   └── parse.ts        # Structured output parsing + validation
│   │   │   ├── rationale/
│   │   │   │   └── rationale.ts    # Generate rationale from step artifacts
│   │   │   └── db/
│   │   │       ├── schema.ts       # Table definitions
│   │   │       ├── migrate.ts      # Run migrations on startup
│   │   │       └── queries.ts      # Typed query functions
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── shared/                     # Types and constants shared across packages
│       ├── src/
│       │   ├── types.ts            # All core interfaces (Task, Plan, Run, Step, etc.)
│       │   ├── enums.ts            # Status enums, risk levels, step types
│       │   └── constants.ts        # Config defaults, paths, limits
│       ├── package.json
│       └── tsconfig.json
│
├── fixtures/                       # Eval repos (Sage's domain)
│   └── failing-test-simple/        # Golden path fixture (first one built)
├── package.json                    # Workspace root
├── tsconfig.base.json              # Shared TS config
└── .env.example                    # LLM API key template
```

### Interface: CLI → Engine

The CLI does not contain business logic. It calls the engine as a library.

```typescript
// packages/engine/src/index.ts

export interface EngineOptions {
  repoPath: string;
  taskDescription: string;
  constraints?: string[];
  filePaths?: string[];
  command?: string;         // e.g., "npm test -- auth.test.ts"
  autoApprove?: boolean;    // For eval harness; false in interactive use
}

export interface EngineCallbacks {
  onPlanReady: (plan: Plan) => Promise<PlanDecision>;   // Block for user input
  onStepComplete: (step: Step) => void;                 // Progress update
  onCheckpoint: (checkpoint: Checkpoint) => void;        // Checkpoint created
  onReviewReady: (review: ReviewSummary) => Promise<ReviewDecision>;
  onError: (error: EngineError) => void;
}

export async function runTask(
  options: EngineOptions,
  callbacks: EngineCallbacks
): Promise<TaskResult> { ... }
```

The CLI implements `EngineCallbacks` with terminal I/O. The governance UI (M2) will implement the same callbacks over REST/SSE. The engine doesn't know or care which surface is connected.

---

## SQLite Schema

One database file: `~/.steward/steward.db`. Created on first run. Migrations run on engine startup.

### Migration 001: Initial Schema

```sql
-- Repos
CREATE TABLE repos (
  id          TEXT PRIMARY KEY,
  root_path   TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_task_at TEXT
);

-- Memory (1:1 with repo, mutable profile)
CREATE TABLE memory (
  id          TEXT PRIMARY KEY,
  repo_id     TEXT NOT NULL UNIQUE REFERENCES repos(id),
  profile     TEXT NOT NULL,  -- JSON blob: RepoProfile
  confidence  REAL NOT NULL DEFAULT 0.0,
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Tasks (mutable: status, completed_at)
CREATE TABLE tasks (
  id            TEXT PRIMARY KEY,
  repo_id       TEXT NOT NULL REFERENCES repos(id),
  input_type    TEXT NOT NULL,  -- 'test_failure' | 'stack_trace' | 'bug_description' | 'cleanup'
  input_desc    TEXT NOT NULL,
  input_files   TEXT,           -- JSON array of file paths, nullable
  input_command TEXT,           -- Shell command, nullable
  constraints   TEXT,           -- JSON array of strings, nullable
  status        TEXT NOT NULL DEFAULT 'pending',
  risk_level    TEXT,           -- 'low' | 'medium' | 'high', set after grounding
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  completed_at  TEXT
);

-- Plans (mutable: status only; content is immutable once written)
CREATE TABLE plans (
  id              TEXT PRIMARY KEY,
  task_id         TEXT NOT NULL REFERENCES tasks(id),
  diagnosis       TEXT NOT NULL,
  approach        TEXT NOT NULL,
  affected_files  TEXT NOT NULL,   -- JSON array
  checks          TEXT NOT NULL,   -- JSON array of PlannedCheck
  risk_level      TEXT NOT NULL,
  scope           TEXT NOT NULL,   -- 'small' | 'medium' | 'large'
  status          TEXT NOT NULL DEFAULT 'proposed',
  planned_steps   TEXT NOT NULL,   -- JSON array of PlannedStep
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Runs (mutable: status, ended_at, token counts)
CREATE TABLE runs (
  id              TEXT PRIMARY KEY,
  task_id         TEXT NOT NULL REFERENCES tasks(id),
  plan_id         TEXT NOT NULL REFERENCES plans(id),
  worktree_path   TEXT NOT NULL,
  branch          TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'running',
  started_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ended_at        TEXT,
  prompt_tokens   INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0
);

-- Steps (append-only)
CREATE TABLE steps (
  id          TEXT PRIMARY KEY,
  run_id      TEXT NOT NULL REFERENCES runs(id),
  idx         INTEGER NOT NULL,
  type        TEXT NOT NULL,     -- 'inspect' | 'edit' | 'verify' | 'adjust'
  description TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending',
  duration_ms INTEGER,
  route       TEXT NOT NULL,     -- 'llm' | 'deterministic'
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Checkpoints (append-only)
CREATE TABLE checkpoints (
  id              TEXT PRIMARY KEY,
  run_id          TEXT NOT NULL REFERENCES runs(id),
  idx             INTEGER NOT NULL,
  git_commit_hash TEXT NOT NULL,
  trigger         TEXT NOT NULL,  -- 'pre_edit' | 'post_edit' | 'pre_risky_op' | 'final'
  summary         TEXT NOT NULL,
  changed_files   TEXT NOT NULL,  -- JSON array
  test_status     TEXT,           -- 'pass' | 'fail' | 'not_run', nullable
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Artifacts (append-only)
CREATE TABLE artifacts (
  id          TEXT PRIMARY KEY,
  step_id     TEXT NOT NULL REFERENCES steps(id),
  type        TEXT NOT NULL,     -- 'diff' | 'test_output' | 'lint_output' | 'rationale' | 'log' | 'error'
  content     TEXT NOT NULL,
  file_path   TEXT,              -- Nullable, if tied to a specific file
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Indexes
CREATE INDEX idx_tasks_repo ON tasks(repo_id);
CREATE INDEX idx_plans_task ON plans(task_id);
CREATE INDEX idx_runs_task ON runs(task_id);
CREATE INDEX idx_steps_run ON steps(run_id);
CREATE INDEX idx_checkpoints_run ON checkpoints(run_id);
CREATE INDEX idx_artifacts_step ON artifacts(step_id);
```

### Migration Strategy

Simple and linear. No ORM. No migration framework.

```typescript
// packages/engine/src/db/migrate.ts

const MIGRATIONS = [
  { version: 1, sql: MIGRATION_001 },
  // future: { version: 2, sql: MIGRATION_002 },
];

// On engine startup:
// 1. Open or create steward.db
// 2. Create migrations table if not exists
// 3. Run any migrations with version > current
// 4. WAL mode: PRAGMA journal_mode=WAL;
```

All IDs are UUIDs generated with `crypto.randomUUID()`.

---

## State Machines

### Task Lifecycle

```
                 ┌─────────┐
                 │ pending  │  Task created, repo not yet scanned
                 └────┬────┘
                      │ repo grounded
                      ▼
                 ┌─────────┐
                 │planning  │  LLM generating plan
                 └────┬────┘
                      │ plan ready
                      ▼
              ┌───────────────┐
              │ awaiting_approval │  User reviewing plan
              └───────┬───────┘
                 ┌────┴────┐
              approve    reject ──────────▶ ┌────────┐
                 │                          │ failed  │
                 ▼                          └────────┘
            ┌──────────┐
            │ executing │  Steps running in worktree
            └────┬─────┘
                 │ all steps done
                 ▼
            ┌──────────┐
            │ reviewing │  User inspecting results
            └────┬─────┘
            ┌────┴────────────┐
         accept            rollback ──▶ back to executing (from checkpoint)
            │               revise ──▶ back to planning
            ▼
        ┌───────────┐
        │ completed  │  PR-ready
        └───────────┘

  At any point:
    user stops ──▶ ┌─────────┐
                   │ stopped  │  Partial work preserved
                   └─────────┘
    crash     ──▶ ┌─────────┐
                  │ paused   │  Detected on next startup, offer resume
                  └─────────┘
```

Valid transitions (enforced in code):

```typescript
const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  pending:            ['planning', 'failed', 'stopped'],
  planning:           ['awaiting_approval', 'failed', 'stopped'],
  awaiting_approval:  ['executing', 'failed', 'stopped'],  // approve → executing, reject → failed
  executing:          ['reviewing', 'failed', 'stopped'],
  reviewing:          ['completed', 'executing', 'planning', 'stopped'],  // accept, rollback, revise
  completed:          [],
  failed:             [],
  stopped:            [],
  paused:             ['executing', 'stopped'],  // resume or abandon
};
```

### Worktree Lifecycle

```
steward run invoked
      │
      ▼
  Create worktree
  branch: steward/task-{shortId}
  path: {repoRoot}/.steward-worktrees/{taskId}/
      │
      ▼
  [Execution happens in worktree]
      │
      ├── Task completed ──▶ Worktree branch ready for PR
      │                       User decides: merge/push or leave
      │                       Worktree cleaned up after handoff
      │
      ├── Task stopped ──▶ Worktree preserved at last checkpoint
      │                    steward status shows it
      │                    User can resume or steward cleanup
      │
      └── Task failed ──▶ Worktree at last good checkpoint
                           User can inspect, manually recover, or cleanup
```

Cleanup rule: worktrees for completed tasks are removed after successful handoff. Worktrees for stopped/failed tasks are preserved until the user explicitly cleans up or starts a new task on the same repo.

### Checkpoint Creation Flow

```
  Before first edit:
    git add -A && git commit -m "steward: pre-edit state" (in worktree)
    INSERT INTO checkpoints (trigger='pre_edit', ...)
      │
      ▼
  After each edit cluster:
    git add -A && git commit -m "steward: {summary}" (in worktree)
    INSERT INTO checkpoints (trigger='post_edit', ...)
      │
      ▼
  On task completion:
    git add -A && git commit -m "steward: final state" (in worktree)
    INSERT INTO checkpoints (trigger='final', ...)
```

Rollback:
```
  User requests rollback to checkpoint C
    git reset --hard {C.gitCommitHash} (in worktree)
    UPDATE runs SET status = 'running'
    UPDATE tasks SET status = 'executing'
    Resume execution from the step after checkpoint C
```

---

## Terminal Review Output Contract

What the user sees in the terminal at key moments. This is the contract between the engine and the CLI output layer.

### Plan Display (M0)

```
╔══════════════════════════════════════════════════╗
║  STEWARD — Plan Proposal                         ║
╠══════════════════════════════════════════════════╣
║                                                  ║
║  Task: Fix the failing test in auth module       ║
║  Risk: Low (1 file, tests exist)                 ║
║  Scope: Small                                    ║
║                                                  ║
║  Diagnosis:                                      ║
║  The add() function in math.ts returns a - b     ║
║  instead of a + b.                               ║
║                                                  ║
║  Will change:                                    ║
║  • src/math.ts (line 3)                          ║
║                                                  ║
║  Will verify:                                    ║
║  • npm test -- math.test.ts                      ║
║                                                  ║
╠══════════════════════════════════════════════════╣
║  [a] Approve   [e] Edit constraints   [r] Reject ║
╚══════════════════════════════════════════════════╝
```

### Progress Display (M1)

```
  ● Step 1/3: Inspecting src/math.ts              ✓ (120ms, deterministic)
  ● Step 2/3: Editing src/math.ts                  ✓ (2.1s, llm)
  ● Step 3/3: Running npm test -- math.test.ts     ✓ (3.4s, deterministic)

  Checkpoint created: post-edit #1
```

### Review Display (M1)

```
╔══════════════════════════════════════════════════╗
║  STEWARD — Review                                ║
╠══════════════════════════════════════════════════╣
║                                                  ║
║  Result: Tests pass ✓                            ║
║                                                  ║
║  Changed files (1):                              ║
║  src/math.ts                                     ║
║                                                  ║
║  --- a/src/math.ts                               ║
║  +++ b/src/math.ts                               ║
║  @@ -2,3 +2,3 @@                                 ║
║   export function add(a: number, b: number) {    ║
║  -  return a - b;                                ║
║  +  return a + b;                                ║
║   }                                              ║
║                                                  ║
║  Rationale:                                      ║
║  The arithmetic operator was inverted. The test  ║
║  expected addition but the function performed    ║
║  subtraction.                                    ║
║                                                  ║
║  Checkpoints: [0] pre-edit  [1] post-edit ←      ║
║                                                  ║
╠══════════════════════════════════════════════════╣
║  [a] Accept  [b] Roll back to #0  [s] Stop       ║
╚══════════════════════════════════════════════════╝
```

These are the visual contracts. The exact formatting will iterate, but the information content is fixed.

---

## Milestone 0 Tickets

Goal: `steward run` in a real repo → plausible plan in the terminal.

### M0-1: Project scaffold

**Build:** Monorepo with npm workspaces. `cli`, `engine`, `shared` packages. TypeScript strict mode. Shared `tsconfig.base.json`. Build scripts.

**Acceptance:**
- `npm install` works from root
- `npm run build` compiles all three packages
- `npm run dev` watches for changes
- TypeScript strict mode enabled everywhere

**Dependencies:** None (first ticket).

---

### M0-2: Shared types

**Build:** All core interfaces and enums in `packages/shared/src/types.ts` and `enums.ts`. Task, Plan, Run, Step, Checkpoint, Artifact, Memory, Repo. All status enums with valid transitions.

**Acceptance:**
- Types compile with strict mode
- All status enums have explicit string values
- `TASK_TRANSITIONS` map is defined and exported
- Types match the architecture doc definitions exactly

**Dependencies:** M0-1

---

### M0-3: SQLite schema and DB module

**Build:** Schema from the migration above. `db/schema.ts` with migration SQL. `db/migrate.ts` with startup migration logic. `db/queries.ts` with typed insert/select/update functions for repos, tasks, plans. Use `better-sqlite3`.

**Acceptance:**
- `migrate()` creates all tables on first run
- `migrate()` is idempotent (safe to call repeatedly)
- WAL mode enabled
- Insert and query a task round-trips correctly
- Database file created at `~/.steward/steward.db`
- Typed query functions return proper TypeScript types (not `any`)

**Dependencies:** M0-1, M0-2

---

### M0-4: Repo scanner

**Build:** `engine/src/repo/scanner.ts`. Given a directory path, produces: directory tree (top 3 levels), file count by extension, language detection, package.json parsing (dependencies, scripts), test file detection (files matching `*.test.*`, `*.spec.*`, or in `__tests__/`), test runner detection from scripts.

**Acceptance:**
- Runs against `fixtures/failing-test-simple/` and produces accurate output
- Completes in <5 seconds on a 10k-file repo (use a real OSS repo for this check)
- Returns structured `RepoScanResult` matching the shared types
- Ignores `node_modules`, `.git`, `dist`, `build` directories
- Detects the test runner command from `package.json` scripts

**Dependencies:** M0-1, M0-2

---

### M0-5: LLM client with structured output

**Build:** `engine/src/llm/client.ts`. Calls Anthropic or OpenAI API. Sends a prompt, receives a response, parses it into a typed structure. Supports configurable model (env var). Tracks token usage. Timeout and basic error handling.

**Acceptance:**
- Makes a real API call and receives a response
- Parses structured JSON output from the response (not free-text extraction)
- Handles API errors gracefully (rate limit, timeout, invalid key)
- Token usage (prompt + completion) captured and returned
- Model configurable via `STEWARD_MODEL` env var with sensible default

**Dependencies:** M0-1

---

### M0-6: Planning prompt and parser

**Build:** `engine/src/llm/prompts/plan.ts` and `engine/src/llm/parse.ts`. The planning prompt template takes: task description, repo scan result, relevant file contents. Returns a structured plan. Parser validates the LLM response against the `Plan` type using Zod.

**Acceptance:**
- Given `fixtures/failing-test-simple/` + "fix the failing test", produces a plan that:
  - References `src/math.ts` in `affectedFiles`
  - Has a non-empty `diagnosis`
  - Has at least one step
  - Has a runnable check command
- Zod validation catches malformed LLM output and returns a typed error
- Prompt fits within context limits (measure: log token count)

**Dependencies:** M0-4, M0-5

---

### M0-7: CLI entry point (`steward run`)

**Build:** `packages/cli/src/index.ts` and `commands/run.ts`. Parses `steward run "<task>"` with optional `--repo <path>` and `--command <cmd>` flags. Calls the engine, displays the plan using the terminal output contract.

**Acceptance:**
- `npx steward run "fix the failing test"` works from inside a git repo
- If `--repo` is omitted, uses current working directory
- Displays the plan in the terminal matching the Plan Display contract
- Asks for approval (a/e/r) and captures user input
- Displays spinner/progress while waiting for LLM response
- On reject: exits cleanly with a message

**Dependencies:** M0-3, M0-6

---

### M0-8: Golden path end-to-end (M0 scope)

**Build:** Run `steward run "fix the failing test"` against `fixtures/failing-test-simple/`. Manually verify the full M0 loop: CLI → repo scan → LLM plan → terminal display → user approval.

This is not a code ticket. It's a validation gate.

**Acceptance:**
- Plan references the correct file
- Plan identifies the bug correctly (or close enough)
- The experience feels like a real tool, not a script
- Time from command to plan display is under 15 seconds
- If something feels broken, file follow-up tickets before starting M1

**Dependencies:** M0-7 (all of M0)

---

## Milestone 1 Tickets

Goal: Full loop — plan → execute → verify → checkpoint → review → rollback — in the terminal.

### M1-1: Git worktree manager

**Build:** `engine/src/git/worktree.ts`. Create a worktree for a task, branched from HEAD. Clean up worktree. List active worktrees. Detect and handle edge cases: dirty working tree, repo not a git repo, worktree already exists for this task.

**Acceptance:**
- Creates worktree at `.steward-worktrees/{taskId}/`
- Branch named `steward/task-{shortId}`
- Worktree is a real filesystem directory with the repo contents
- Cleanup removes the worktree directory and prunes the git worktree reference
- Handles: not a git repo (clear error), dirty working tree (proceeds, working tree untouched), existing worktree (reuses or errors)
- User's working tree has zero changes after worktree creation

**Dependencies:** M0-1, M0-2

---

### M1-2: Shell executor with capture

**Build:** `engine/src/tools/shell.ts`. Run a shell command in a given directory. Capture stdout, stderr, exit code. Timeout support. Returns a structured `CommandResult`.

**Acceptance:**
- Runs `npm test` in a worktree and captures full output
- Timeout kills the process after configurable limit (default: 60s)
- Exit code captured correctly (0 = pass, non-zero = fail)
- Stderr captured separately from stdout
- Works on macOS and Linux (Windows WSL is acceptable)

**Dependencies:** M0-1

---

### M1-3: Code edit applicator

**Build:** `engine/src/exec/edit.ts`. Takes an LLM-proposed edit (file path + new content or diff) and applies it to the worktree. Validates the file exists. Writes the new content. Reports success or failure.

The edit format from the LLM is: file path + complete new file content (not a patch). This is simpler and more reliable than diff-based patching for v1.

**Acceptance:**
- Given a file path and new content, writes the file in the worktree
- Original file in user's working tree is untouched
- If the file doesn't exist: creates it (for new files the LLM proposes)
- If the edit results in a syntax error: reports it (run `tsc --noEmit` on the file)
- Returns a structured `EditResult` with before/after content for diff generation

**Dependencies:** M1-1, M1-2

---

### M1-4: Checkpoint manager

**Build:** `engine/src/checkpoint/checkpoint.ts`. Create a checkpoint: `git add -A && git commit` in the worktree, then INSERT into `checkpoints` table. Rollback to checkpoint: `git reset --hard {hash}` in worktree, update run/task status. List checkpoints for a run.

**Acceptance:**
- `createCheckpoint(runId, trigger, summary)` commits worktree state and returns a Checkpoint
- `rollback(checkpointId)` resets worktree to that commit's state
- After rollback, `git diff {hash}` in the worktree is empty
- Checkpoint metadata in SQLite matches actual git state (file list, commit hash)
- Multiple checkpoints in sequence have monotonically increasing index
- Handles: nothing to commit (no changes since last checkpoint → skip or create empty checkpoint with note)

**Dependencies:** M0-3, M1-1

---

### M1-5: Verification runner

**Build:** `engine/src/verify/verifier.ts`. Run the repo's test command (detected by repo scanner or specified by user). Capture output. Parse pass/fail. Store result as an Artifact.

**Acceptance:**
- Runs the test command in the worktree directory
- Captures output and stores as artifact with `type='test_output'`
- Correctly detects pass/fail from exit code
- If no test command detected: returns `{ status: 'not_run', reason: 'no test command found' }`
- Timeout on long-running tests (configurable, default 120s)

**Dependencies:** M0-4 (scanner for test detection), M1-1 (worktree), M1-2 (shell executor)

---

### M1-6: Edit prompt template

**Build:** `engine/src/llm/prompts/edit.ts`. Prompt template for the LLM to produce code edits. Takes: plan, affected file contents, task context. Returns: file path + complete new file content for each file to change.

The prompt must instruct the LLM to return the complete file content (not patches) as a structured JSON response with `{ file: string, content: string }[]`.

**Acceptance:**
- Given `fixtures/failing-test-simple/` plan + file contents, LLM returns a valid edit
- Output is parseable JSON matching the expected schema
- Edited file content is valid TypeScript (for the fixture)
- Zod validation catches malformed edit responses

**Dependencies:** M0-5, M0-6

---

### M1-7: Execution engine (step runner)

**Build:** `engine/src/exec/executor.ts`. The core loop: takes an approved plan, creates a worktree, creates pre-edit checkpoint, executes steps (inspect → edit → verify), creates post-edit checkpoint, handles verify failure (one retry via adjust step), reports final status.

This is the integration point for M1-1 through M1-6.

**Acceptance:**
- Given an approved plan for `fixtures/failing-test-simple/`:
  1. Creates worktree
  2. Creates pre-edit checkpoint
  3. Applies edit to `src/math.ts`
  4. Runs `npm test`
  5. Creates post-edit checkpoint
  6. Reports result
- Each step is persisted to SQLite before the next begins (persist-before-proceed)
- If the edit makes tests fail: runs one adjust cycle (send failure context to LLM, get revised edit, retry)
- If adjust also fails: marks task as failed with clear error artifact
- Token usage accumulated across all steps

**Dependencies:** M1-1, M1-2, M1-3, M1-4, M1-5, M1-6

---

### M1-8: Rationale generator

**Build:** `engine/src/rationale/rationale.ts`. After execution completes, send the diff + plan + task to the fast LLM model. Get back a concise rationale explaining what changed and why. Store as an Artifact.

**Acceptance:**
- Rationale references actual changed files (invariant R1)
- Rationale does not reference files that weren't changed (invariant R2)
- Rationale is concise (target: 2-5 sentences for a simple fix)
- Uses the fast/cheap model, not the planning model

**Dependencies:** M0-5 (LLM client), M1-7 (needs diff data from execution)

---

### M1-9: Terminal review experience

**Build:** `packages/cli/src/output/terminal.ts` (extended). After execution completes, display the Review Output contract: diff, rationale, test results, checkpoints, and action menu (accept/rollback/stop).

**Acceptance:**
- Displays diff with color (green/red)
- Displays rationale
- Displays test status (pass/fail with summary)
- Lists checkpoints with index and summary
- Accept: prints success message, shows next steps (branch name for PR)
- Rollback: calls checkpoint manager, re-displays from the rolled-back state
- Stop: preserves current state, exits with message about how to resume

**Dependencies:** M1-7, M1-8

---

### M1-10: Golden path end-to-end (M1 scope)

**Build:** Run the full loop against `fixtures/failing-test-simple/`. Also run against one real-world repo (the steward repo itself, or another OSS project with a known failing test).

This is the M1 validation gate. The dogfood checkpoint from the milestone plan.

**Acceptance:**
- `steward run "fix the failing test"` on the fixture:
  1. Plan displayed, references correct file
  2. User approves
  3. Edit applied, test passes
  4. Checkpoint exists
  5. Review shows correct diff and rationale
  6. Accept works
  7. Rollback works (roll back, verify pre-edit state restored, re-run)
- Against a real repo:
  1. Plan is plausible
  2. Execution completes or fails honestly
  3. Nothing in the user's working tree is modified
  4. The experience feels like a trustworthy tool, not a fragile script
- Run eval invariants P1, E1, E4, C1, C2, R1 against the fixture run

**Dependencies:** M1-9 (all of M1)

---

## Dependency Graph

```
M0-1 (scaffold)
 ├── M0-2 (types)
 │    ├── M0-3 (SQLite) ─────────────────────┐
 │    ├── M0-4 (repo scanner)                 │
 │    └── M1-1 (worktree manager) ────────────┤
 │                                             │
 ├── M0-5 (LLM client) ──────────────────┐   │
 │    └── M0-6 (plan prompt) ──────┐      │   │
 │         └── M0-7 (CLI) ─────────┤      │   │
 │              └── M0-8 (golden)  │      │   │
 │                                  │      │   │
 ├── M1-2 (shell executor) ────────┤      │   │
 │                                  │      │   │
 └── M1-3 (edit applicator) ───────┤      │   │
      needs M1-1, M1-2             │      │   │
                                    │      │   │
 M1-4 (checkpoint mgr) ────────────┤      │   │
   needs M0-3, M1-1                │      │   │
                                    │      │   │
 M1-5 (verification) ──────────────┤      │   │
   needs M0-4, M1-1, M1-2         │      │   │
                                    │      │   │
 M1-6 (edit prompt) ───────────────┤      │   │
   needs M0-5, M0-6               │      │   │
                                    ▼      │   │
                              M1-7 (executor)  │
                                    │          │
                              M1-8 (rationale) │
                                    │          │
                              M1-9 (terminal review)
                                    │
                              M1-10 (golden path)
```

### Parallelization Opportunities

With 2 engineers, the optimal split is:

**Engineer A (engine focus):** M0-1 → M0-2 → M0-3 → M0-5 → M0-6 → M1-6 → M1-7 → M1-8

**Engineer B (tools focus):** (after M0-1, M0-2) M0-4 → M1-1 → M1-2 → M1-3 → M1-4 → M1-5

Both converge at M1-7 (executor integrates everything), then M1-9, M1-10 together.

**Solo founder:** Linear path: M0-1 → M0-2 → M0-3 → M0-5 → M0-4 → M0-6 → M0-7 → M0-8 → M1-1 → M1-2 → M1-3 → M1-4 → M1-5 → M1-6 → M1-7 → M1-8 → M1-9 → M1-10

---

## Golden Path Fixture

Before full scaffold, create `fixtures/failing-test-simple/` and manually run through the loop, mocking pieces as needed.

```
fixtures/failing-test-simple/
├── src/
│   └── math.ts
├── tests/
│   └── math.test.ts
├── package.json
└── tsconfig.json
```

`src/math.ts`:
```typescript
export function add(a: number, b: number): number {
  return a - b;
}
```

`tests/math.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { add } from '../src/math';

describe('add', () => {
  it('adds two numbers', () => {
    expect(add(2, 3)).toBe(5);
  });

  it('handles negative numbers', () => {
    expect(add(-1, 1)).toBe(0);
  });
});
```

`package.json`:
```json
{
  "name": "failing-test-simple",
  "private": true,
  "scripts": {
    "test": "vitest run"
  },
  "devDependencies": {
    "vitest": "^3.0.0",
    "typescript": "^5.7.0"
  }
}
```

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "strict": true,
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "outDir": "dist"
  },
  "include": ["src"]
}
```

This fixture should be created and verified (tests actually fail) before any engine code is written.

---

## Related Documents

- [V1 product architecture](v1-product-architecture.md): Surfaces, objects, data flow, constraints.
- [Eval suite](eval-suite.md): Fixtures, invariants, metrics.
- [V1 milestone build plan](v1-milestone-build-plan.md): High-level milestones and gates.
- [V1 product spec](v1-product-spec.md): User flow and success criteria.
