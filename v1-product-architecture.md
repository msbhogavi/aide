# V1 Product Architecture

Date: 2026-04-01

## Purpose

This document defines the architecture for the first trustworthy loop. It gives the team a shared mental model of surfaces, objects, data flow, and boundaries — enough to build without accidental complexity, not enough to over-design for a future that hasn't been validated.

This is architecture for a single-user, single-task, local-first stewardship system. Nothing more.

## Core Product Surfaces

Six surfaces. Each has a clear role in the loop.

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                     │
│   ┌────────────────┐         ┌──────────────────────────────┐      │
│   │  CLI / Editor   │────────▶│       Task Engine             │      │
│   │  Entry Point    │         │  (Node.js process)           │      │
│   └────────────────┘         │                              │      │
│                              │  ┌───────────────────────┐   │      │
│   ┌────────────────┐         │  │  Model / Tool Router   │   │      │
│   │  Governance UI  │◀──SSE──│  │  (decides LLM vs det.) │   │      │
│   │  (localhost)    │────▶───│  └───────────────────────┘   │      │
│   └────────────────┘         │                              │      │
│                              │  ┌───────────────────────┐   │      │
│                              │  │  Git / Worktree Layer  │   │      │
│                              │  │  (isolation + ckpt)    │   │      │
│                              │  └───────────────────────┘   │      │
│                              │                              │      │
│                              │  ┌───────────────────────┐   │      │
│                              │  │  Local State / Memory  │   │      │
│                              │  │  (SQLite)              │   │      │
│                              │  └───────────────────────┘   │      │
│                              └──────────────────────────────┘      │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 1. CLI / Editor Entry Point

The door. Lightweight. Stays in the developer's existing workflow.

- `steward run "fix the auth test"` — starts a task
- `steward init` — first-run repo profiling
- `steward status` — check active task
- VS Code: "Run with Steward" command passes context to CLI

The CLI starts the engine process if it isn't running. It does not contain orchestration logic. It sends a task to the engine and either tails output in the terminal or opens the governance UI.

**Technology:** Node.js CLI (TypeScript). Minimal dependencies. Argument parsing, terminal output, browser launch.

### 2. Task Engine

The brain. A single Node.js process that orchestrates the entire loop.

Responsibilities:
- Receives tasks from CLI
- Runs the system loop (intake → plan → execute → verify → checkpoint → handoff)
- Makes all routing decisions (what's LLM, what's deterministic)
- Manages state in SQLite
- Pushes real-time updates to the governance UI via SSE
- Exposes a REST API for the governance UI to send user actions (approve, rollback, revise)

The engine is a **single process, single task at a time** in v1. No worker pool. No job queue. No distributed anything. One task runs to completion (or user-initiated stop) before the next begins.

**Technology:** Node.js (TypeScript). Express/Fastify for the API. Event emitters internally for coordination.

### 3. Governance UI

The trust surface. Where users inspect, approve, and control.

- Auto-opens in browser when a task reaches a decision point
- Shows: task status, plan details, checkpoint timeline, diffs with rationale, test results
- Accepts: approve plan, rollback to checkpoint, request revision, stop task
- Receives real-time updates from the engine via Server-Sent Events

The governance UI is a consumer of the engine's API. It does not contain business logic. If the engine dies, the UI shows a disconnected state and offers recovery guidance.

**Technology:** React + Vite + Tailwind, served by the engine process on `localhost:{port}`.

### 4. Local State / Memory Layer

The persistence layer. SQLite, local to the user's machine.

Stores:
- All core objects (Task, Plan, Run, Step, Checkpoint, Artifact, Memory)
- Repo profiles (structure, conventions, framework detection)
- Task history (outcomes, for later cross-task learning)

SQLite is the only data store. No Redis. No Postgres. No filesystem JSON blobs. One `.db` file per installation, stored in a Steward config directory (e.g., `~/.steward/steward.db`).

**Access pattern:** The engine is the only writer. The governance UI reads via the engine's API, never directly. WAL mode enabled for read concurrency.

### 5. Git / Worktree Isolation Layer

The safety net. Every task runs in its own git worktree.

- `steward run` creates a worktree branched from the user's current HEAD
- All edits happen in the worktree, never in the user's working tree
- Checkpoints are commits on the task branch
- Rollback = `git reset --hard` to a checkpoint commit in the worktree
- Handoff = the task branch is ready for PR (push, or merge into the user's branch)

The worktree layer handles: creation, cleanup, branch naming, commit message generation, conflict detection, and the edge cases (dirty worktree, untracked files, submodules, shallow clones).

**What the user's repo never experiences:** unexpected modifications, lost uncommitted work, or branch pollution from abandoned tasks. Worktrees are cleaned up on task completion or user-initiated stop.

### 6. Model / Tool Router

The cost brain. Decides what gets an LLM call and what doesn't.

The routing rule is simple and explicit in v1:

| Operation | Route | Rationale |
|---|---|---|
| Code search | ripgrep | Deterministic, fast, free |
| Symbol extraction | tree-sitter (if available) | Deterministic, structured |
| File reading | filesystem | Deterministic |
| Git history/blame/diff | git CLI | Deterministic, trusted |
| Test execution | user's test runner | Deterministic, authoritative |
| Lint/type check | user's linter/tsc | Deterministic, authoritative |
| **Planning** | **Strong model** (Claude/GPT-4 class) | Requires reasoning |
| **Code editing** | **Strong model** | Requires reasoning + context |
| **Summarization** | **Fast model** | Low-stakes, high-volume |
| **Rationale generation** | **Fast model** | Structured, bounded |
| **Risk classification** | **Heuristic** | File count + test presence + scope = no model needed |

The router is config-driven, not learned. A map from operation type to handler. No neural routing. No A/B testing. If an operation can be handled deterministically, it must be. LLM calls are the expensive path, not the default path.

---

## Core Objects

Eight objects. Their relationships define the data model.

```
Repo
 │
 ├── Memory (1:1, persistent across tasks)
 │
 └── Task (1:many)
      │
      ├── Plan (1:1 per task)
      │    └── planned Steps (1:many)
      │
      └── Run (1:1 per task in v1)
           │
           ├── Step (1:many, executed in sequence)
           │    └── Artifact (1:many per step)
           │
           └── Checkpoint (1:many per run)
```

### Object Definitions

**Repo**
The repository. Identified by its root path. Links to its memory profile and all tasks run against it.

```typescript
interface Repo {
  id: string;             // UUID
  rootPath: string;       // Absolute path to repo root
  name: string;           // Directory name or git remote name
  createdAt: string;      // ISO 8601
  lastTaskAt: string;     // ISO 8601
}
```

**Memory**
Durable repo-specific knowledge. Generated on first run, updated on subsequent runs.

```typescript
interface Memory {
  id: string;
  repoId: string;
  profile: RepoProfile;    // Structure, languages, frameworks, conventions
  updatedAt: string;
  confidence: number;       // 0-1, how fresh/complete the profile is
}

interface RepoProfile {
  structure: DirectoryMap;          // Top-level dirs + purpose guesses
  languages: LanguageBreakdown;    // Language → file count, line count
  frameworks: string[];             // Detected frameworks (React, Express, etc.)
  testPatterns: TestPattern[];      // Where tests live, naming conventions, runner
  conventions: Convention[];        // Naming, import order, file organization
  dependencies: DependencySummary;  // Key deps from manifest files
}
```

**Task**
A user request. The top-level unit of work.

```typescript
interface Task {
  id: string;
  repoId: string;
  input: TaskInput;         // What the user provided
  constraints: string[];    // User-specified constraints ("no new deps")
  status: TaskStatus;       // pending | planning | executing | reviewing | completed | failed | stopped
  riskLevel: RiskLevel;     // low | medium | high (computed after repo grounding)
  createdAt: string;
  completedAt: string | null;
}

interface TaskInput {
  type: 'test_failure' | 'stack_trace' | 'bug_description' | 'cleanup';
  description: string;      // Natural language or pasted content
  filePaths?: string[];     // Optional file scope
  command?: string;         // Optional shell command (e.g., test command)
}
```

**Plan**
A bounded proposed approach. Created by the planner, approved by the user.

```typescript
interface Plan {
  id: string;
  taskId: string;
  diagnosis: string;        // What the system thinks is wrong
  approach: string;         // How it intends to fix it
  affectedFiles: string[];  // Files likely to change
  checks: PlannedCheck[];   // What verification will be run
  riskLevel: RiskLevel;
  scope: 'small' | 'medium' | 'large';
  status: PlanStatus;       // proposed | approved | rejected | revised
  steps: PlannedStep[];     // Ordered list of intended actions
}
```

**Run**
An execution session. Links a task to its actual steps and checkpoints.

```typescript
interface Run {
  id: string;
  taskId: string;
  planId: string;
  worktreePath: string;     // Path to the git worktree for this run
  branch: string;           // Git branch name for this task
  status: RunStatus;        // running | paused | completed | failed | rolled_back
  startedAt: string;
  endedAt: string | null;
  tokenUsage: TokenUsage;   // Total LLM tokens consumed
}
```

**Step**
A single execution unit within a run.

```typescript
interface Step {
  id: string;
  runId: string;
  index: number;            // Execution order
  type: StepType;           // 'inspect' | 'edit' | 'verify' | 'adjust'
  description: string;      // What this step does
  status: StepStatus;       // pending | running | completed | failed | skipped
  duration: number;         // Milliseconds
  route: 'llm' | 'deterministic';  // How this step was executed
}
```

**Checkpoint**
A restorable state snapshot at a meaningful point in the run.

```typescript
interface Checkpoint {
  id: string;
  runId: string;
  index: number;                // Checkpoint order
  gitCommitHash: string;        // The commit in the worktree
  trigger: CheckpointTrigger;   // 'pre_edit' | 'post_edit' | 'pre_risky_op' | 'final'
  summary: string;              // Human-readable summary of state
  changedFiles: string[];       // Files changed since last checkpoint
  testStatus: TestStatus | null;  // Pass/fail/not-run
  createdAt: string;
}
```

**Artifact**
Evidence produced by a step: logs, diffs, test output, rationale.

```typescript
interface Artifact {
  id: string;
  stepId: string;
  type: ArtifactType;       // 'diff' | 'test_output' | 'lint_output' | 'rationale' | 'log' | 'error'
  content: string;          // The actual content
  filePath?: string;        // If tied to a specific file
  createdAt: string;
}
```

---

## The System Loop

Nine phases. One task at a time, strictly sequential.

```
 ┌──────────┐
 │  INTAKE   │  User provides task via CLI/editor
 └────┬─────┘
      │
      ▼
 ┌──────────┐
 │  GROUND   │  Scan repo, load memory, build context
 └────┬─────┘
      │
      ▼
 ┌──────────┐
 │   PLAN    │  LLM proposes bounded plan + risk level
 └────┬─────┘
      │
      ▼
 ┌──────────┐
 │  APPROVE  │  User reviews plan → approve / edit / reject
 └────┬─────┘  (governance UI or terminal)
      │
      ▼
 ┌──────────┐
 │  EXECUTE  │  Apply edits in worktree (steps, checkpoints)
 └────┬─────┘
      │
      ▼
 ┌──────────┐
 │  VERIFY   │  Run tests, lint, type checks (deterministic)
 └────┬─────┘
      │
      ├── FAIL ──▶ adjust + retry (once) or report failure
      │
      ▼
 ┌──────────┐
 │CHECKPOINT │  Commit worktree state, record metadata
 └────┬─────┘
      │
      ▼
 ┌──────────┐
 │  REVIEW   │  User inspects result → accept / rollback / revise
 └────┬─────┘
      │
      ▼
 ┌──────────┐
 │ HANDOFF   │  Generate PR, summarize rationale, clean up
 └──────────┘
```

### Phase Details

**1. Intake**
- CLI parses input, validates repo path exists, sends task to engine
- Engine creates a `Task` record in SQLite
- If repo has no `Memory`, schedule a profile scan before planning

**2. Ground**
- Load `Memory.profile` if it exists
- Run repo scanner: directory tree, test file detection, dependency analysis
- If first run: generate full profile, store in SQLite (target: <30s for 100k LOC)
- Build context window: task + relevant files + conventions + recent changes
- Output to user: task understanding, affected area, confidence/risk

**3. Plan**
- Send context to strong LLM with planning prompt
- Parse structured output into `Plan` with `PlannedStep[]`
- Validate: all referenced files exist, proposed checks are runnable
- Assign `riskLevel` via heuristic (file count × test coverage × change scope)
- Store plan in SQLite, push to governance UI

**4. Approve**
- Block execution until user acts
- Small/low-risk: one-line plan in terminal, approve with Enter
- Medium/high-risk: full plan in governance UI with file list, risk, scope
- User can add constraints, narrow scope, or reject entirely
- Store decision as `Plan.status`

**5. Execute**
- Create git worktree for the task
- Create pre-edit checkpoint (commit current worktree state)
- Execute steps in sequence:
  - `inspect`: read files, extract symbols (deterministic)
  - `edit`: apply LLM-proposed changes to files
  - `verify`: run test/lint/type check (deterministic)
  - `adjust`: if verify fails, send failure context to LLM for one retry
- Each meaningful state change triggers a checkpoint
- If an edit fails to apply, report the failure — do not retry silently

**6. Verify**
- Run the user's test command in the worktree
- Run linter/type checker if configured
- Capture all output as `Artifact` records
- If tests fail after adjustment: stop, report honestly, offer rollback

**7. Checkpoint**
- Commit worktree state with structured commit message
- Record `Checkpoint` in SQLite with: changed files, summary, test status
- Link checkpoint to its git commit hash for rollback

**8. Review**
- Present to user: diff summary, rationale by change cluster, test results, unresolved risks
- User actions: accept all, rollback to a specific checkpoint, request revision, stop and keep partial work
- Rollback: `git reset --hard {checkpoint.gitCommitHash}` in worktree, update SQLite

**9. Handoff**
- Generate: PR title, PR body (with rationale, checks run, known limitations)
- Create branch from worktree, optionally push (with user confirmation)
- Update `Memory` if the task revealed new repo knowledge
- Clean up worktree
- Mark task as completed

### Proportional Governance in the Loop

The loop adapts based on `riskLevel`:

| | Low Risk | Medium Risk | High Risk |
|---|---|---|---|
| **Plan detail** | One-line summary | File list + approach | Full diagnosis + per-file plan |
| **Approval UX** | Terminal, confirm with Enter | Governance UI, review details | Governance UI, explicit approval required |
| **Checkpoint frequency** | Before first edit + final | Before/after each edit cluster | Before/after each individual edit |
| **Rationale depth** | Task-level summary | Per-file rationale | Per-change rationale |
| **Verification** | Run tests once | Run tests + lint | Run tests + lint + type check + manual risk note |

Risk classification is a heuristic, not a model. It should feel proportional, not mathematically authoritative. The system never presents a risk "score" — it presents a governance level.

The heuristic signals that feed governance level:
- **How many files are likely to change?** (1-2 vs. 3-10 vs. 10+)
- **Do tests exist for the affected area?** (yes / partial / no)
- **Does the change cross module boundaries?** (single module vs. cross-module vs. touches public API)

These signals map to governance behavior, not to a displayed number:
- **Light governance:** One-line plan, confirm in terminal, minimal checkpointing.
- **Standard governance:** Plan with file list in governance UI, checkpoints at edit clusters.
- **Heavy governance:** Full plan with per-file detail, explicit approval, checkpoints at each individual edit.

The user sees "this is a small, well-tested change" or "this touches 12 files with no test coverage" — not "risk score: 7.3."

---

## Data Flow

### Where data lives

| Data | Storage | Lifetime |
|---|---|---|
| Task, Plan, Run, Step, Checkpoint, Artifact | SQLite | Permanent (until user deletes) |
| Memory / Repo Profile | SQLite | Persistent across tasks, refreshable |
| Worktree files (code edits) | Git worktree on filesystem | Task duration, cleaned up on completion |
| Checkpoint state | Git commits on task branch | Permanent in git history |
| LLM prompts/responses | SQLite (as Artifacts) | Permanent (for debugging and rationale) |
| Engine ↔ UI communication | REST + SSE over localhost | Ephemeral |

### What crosses boundaries

```
CLI ──task description──▶ Engine
Engine ──plan/status/checkpoints──▶ Governance UI (SSE)
Governance UI ──approve/rollback/revise──▶ Engine (REST POST)
Engine ──edits──▶ Git Worktree (filesystem)
Engine ──queries──▶ SQLite (read/write)
Engine ──prompts──▶ LLM API (network)
Engine ──commands──▶ Deterministic Tools (shell: ripgrep, git, test runner)
```

### API Surface (Engine ↔ Governance UI)

REST endpoints served by the engine on localhost:

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/tasks` | Create a new task |
| `GET` | `/tasks/:id` | Get task with plan, run, checkpoints |
| `POST` | `/tasks/:id/approve` | Approve the plan |
| `POST` | `/tasks/:id/reject` | Reject the plan |
| `POST` | `/tasks/:id/revise` | Request plan revision with constraints |
| `POST` | `/tasks/:id/rollback/:checkpointId` | Rollback to checkpoint |
| `POST` | `/tasks/:id/stop` | Stop execution, keep partial work |
| `GET` | `/tasks/:id/diff` | Get current diff with rationale |
| `GET` | `/tasks/:id/events` | SSE stream for real-time updates |
| `GET` | `/repos/:id/memory` | Get repo profile |
| `PUT` | `/repos/:id/memory` | User edits repo profile |

No authentication in v1 (localhost only). No CORS complexity (same origin, served by the same process).

---

## Directory Structure

```
steward/
├── packages/
│   ├── cli/                    # CLI entry point
│   │   ├── src/
│   │   │   ├── index.ts        # Argument parsing, engine launch
│   │   │   ├── commands/       # run, init, status
│   │   │   └── output/         # Terminal formatting
│   │   └── package.json
│   │
│   ├── engine/                 # Task engine (core)
│   │   ├── src/
│   │   │   ├── server.ts       # Express/Fastify + SSE setup
│   │   │   ├── task/           # TaskManager, intake, lifecycle
│   │   │   ├── repo/           # RepoScanner, profiler, memory
│   │   │   ├── plan/           # Planner, risk classifier
│   │   │   ├── exec/           # Executor, step runner, retry
│   │   │   ├── verify/         # Test/lint runner, result capture
│   │   │   ├── checkpoint/     # CheckpointManager, rollback
│   │   │   ├── handoff/        # PR generator, branch ops
│   │   │   ├── llm/            # LLM client, prompt templates, router
│   │   │   ├── tools/          # ripgrep, git, shell wrappers
│   │   │   ├── db/             # SQLite schema, migrations, queries
│   │   │   └── rationale/      # Rationale generator
│   │   └── package.json
│   │
│   ├── ui/                     # Governance web UI
│   │   ├── src/
│   │   │   ├── App.tsx
│   │   │   ├── components/     # Plan, Checkpoint, Diff, Review
│   │   │   ├── hooks/          # useTask, useSSE, useCheckpoints
│   │   │   └── api/            # REST client
│   │   └── package.json
│   │
│   └── vscode/                 # VS Code extension
│       ├── src/
│       │   └── extension.ts    # Command registration, CLI delegation
│       └── package.json
│
├── fixtures/                   # Test repos for eval (Sage's domain)
├── package.json                # Workspace root (npm workspaces)
└── tsconfig.base.json
```

Monorepo with npm workspaces. Four packages. The engine is the center of gravity.

---

## Explicit Non-Goals for V1

These are not deferred features. They are decisions not to build.

| Non-Goal | Why Not |
|---|---|
| **Cloud sync** | The first loop is local. Prove trust before adding sync complexity. |
| **Team collaboration** | Single user, single repo, single task. Multi-user adds auth, permissions, conflict resolution. |
| **Enterprise controls** | No audit logs, no policy engines, no SSO. These are post-traction features. |
| **Parallel multi-task orchestration** | One task at a time. Concurrency adds state management complexity that obscures whether the single-task loop works. |
| **Deep long-term memory learning** | V1 memory is a repo profile: structure, conventions, dependencies. Cross-task pattern learning is v1.1. The schema accommodates it; the logic doesn't implement it. |
| **Custom model hosting** | API calls to Anthropic/OpenAI. No self-hosted models. No fine-tuning pipeline. |
| **Plugin/extension system** | No third-party tool integration beyond the deterministic tool layer. |
| **Language-specific deep optimization** | V1 is tuned for TypeScript/JavaScript repos (prompt templates, convention detection, test runner integration). The repo scanner and tool layer work generically — Python, Go, and Rust repos will get basic support through ripgrep, git, and generic test runner invocation. But there is no per-language optimization beyond the primary stack. |
| **CI/CD integration** | The system generates a branch. It does not push, deploy, or interact with CI pipelines. |
| **Chat-centric product surface** | This is a task runner, not a conversational assistant. There is no open-ended chat window as a primary interaction. Users do communicate with the system in natural language — to describe tasks, add constraints, and request plan revisions — but these are structured inputs at specific points in the loop, not a free-form conversation. |

---

## Key Architectural Constraints

These are load-bearing decisions. Changing them changes the product.

1. **Single process.** The engine is one Node.js process. No microservices, no worker pool, no message bus. Simplicity over scalability. If the single process becomes a bottleneck, that means we have users — a good problem.

2. **SQLite only.** No external databases. The entire state fits in one file. This is a feature: portability, no setup, and the user owns their data.

3. **Git worktrees for isolation.** Not containers, not VMs, not filesystem snapshots. Git is the isolation layer because developers already trust git. Checkpoint = commit. Rollback = reset. This is inspectable by definition.

4. **LLM calls are the expensive path.** The default is deterministic. The router sends work to an LLM only when reasoning is required. This is a cost decision and a speed decision.

5. **The governance UI is a consumer, not a controller.** All logic lives in the engine. The UI renders state and sends user actions. If the UI crashes, the engine keeps running. If the engine crashes, the UI shows a recovery state.

6. **Localhost only.** No remote access, no tunneling, no auth. The web UI is served on `localhost` and accessed by the same user who started the CLI. Security boundary = the user's machine.

---

## Crash Semantics and Durability

The engine is a single process. Processes crash. The system must handle this without losing user trust or corrupting state.

### What is guaranteed durable at each phase

| Phase | What's persisted before entering | Crash consequence |
|---|---|---|
| **Intake** | `Task` record written to SQLite | Task exists but never started. User re-runs. |
| **Ground** | Nothing new (repo scan is read-only) | Harmless. Re-scan on next attempt. |
| **Plan** | `Plan` written after LLM returns | If crash during LLM call: no plan, user re-runs. If crash after write: plan exists, can resume. |
| **Approve** | `Plan.status` updated on user action | User re-approves. No data loss. |
| **Execute** | Each `Step` written after completion. `Checkpoint` committed to git before proceeding. | Worst case: one in-flight step is lost. Worktree is in the state of the last checkpoint. User can resume from that checkpoint or rollback. |
| **Verify** | Test/lint output written as `Artifact` after capture | Re-run verification. Deterministic tools produce the same result. |
| **Checkpoint** | Git commit + SQLite record | If crash between git commit and SQLite write: orphaned git commit, but worktree is safe. Recovery: scan worktree branch for commits not in SQLite, reconcile. |
| **Review** | User actions update `Task`/`Run` status | User re-reviews from current state. |
| **Handoff** | Branch and commits exist in git | PR can be generated again from the branch. |

### Recovery behavior

On startup, the engine checks for interrupted runs:

1. Query SQLite for `Run` records with `status = 'running'`.
2. For each: verify the worktree still exists and is consistent with the last checkpoint.
3. If consistent: mark the run as `paused`, present to user with option to resume or abandon.
4. If inconsistent (worktree deleted, git state diverged): mark as `failed` with explanation.

The user never sees silent data loss. Interrupted work is either resumable or explicitly reported as failed.

### The persist-before-proceed rule

The engine follows one rule: **write the result to SQLite before starting the next operation.** No batched writes. No in-memory-only state that survives across steps. Each step completes its write before the next begins.

This is slower than buffering, but it means a crash at any point loses at most one in-flight operation.

---

## SQLite Write Semantics

For a trust product, mutable state must be handled carefully. The bias is toward append-only records with separate mutable status fields.

### Append-only tables (immutable once written)

| Table | Why append-only |
|---|---|
| `artifacts` | Evidence. Once a test ran and produced output, that output is a fact. It must not be overwritten. |
| `checkpoints` | Historical snapshots. Deleting or mutating a checkpoint breaks rollback trust. |
| `steps` | Execution history. Each step happened; the record of it should be permanent. |

### Mutable-status tables (status field updates, core data immutable)

| Table | Mutable field(s) | Why |
|---|---|---|
| `tasks` | `status`, `completedAt` | Lifecycle tracking. The task description and constraints never change after creation. |
| `plans` | `status` | Moves through `proposed → approved → rejected`. The plan content is immutable once generated. |
| `runs` | `status`, `endedAt`, `tokenUsage` | Lifecycle + accumulating cost. The run's linkage to task/plan is immutable. |
| `memory` | `profile`, `updatedAt`, `confidence` | Repo knowledge evolves. But each update is a full profile replacement, not a partial mutation. Old profiles could be versioned in a future iteration. |

### What this gives us

A quasi-audit trail without a full event-sourcing system. Given a task ID, you can reconstruct exactly what happened: the plan that was proposed, every step that was executed, every artifact that was produced, every checkpoint that was created, and the final status. Nothing in that chain was overwritten.

This matters because the product's thesis is stewardship. If the system's own records are opaque or mutable, the trust claim is hollow.

---

## How This Connects to Milestones

| Milestone | Surfaces Built | Objects Active | Loop Phases |
|---|---|---|---|
| M0 (Week 1-2) | CLI | Repo, Task, Plan, Memory | Intake → Ground → Plan |
| M1 (Week 3-5) | CLI (enhanced) | + Run, Step, Checkpoint, Artifact | + Approve → Execute → Verify → Checkpoint → Review |
| M2 (Week 6-8) | + Governance UI | All objects | Full loop through browser |
| M3 (Week 9-11) | + Memory inspection UI | Memory (enhanced) | + Proportional governance scaling |
| M4 (Week 12-14) | + VS Code extension | All objects | + Handoff (PR generation) |

Each milestone adds a surface or deepens the loop. No milestone requires rewriting the previous one.

---

## Related Documents

- [Founder memo](founder-memo.md): Thesis, wedge, moat, risks.
- [V1 product spec](v1-product-spec.md): User flow, data model, success criteria.
- [V1 milestone build plan](v1-milestone-build-plan.md): Sequenced build plan, tech stack, team shape.
