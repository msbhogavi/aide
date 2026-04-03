# V1 Milestone Build Plan

Date: 2026-04-01

## Purpose

This plan sequences the v1 prototype from first commit to first external user. It forces architectural decisions, identifies the hardest risks early, and defines what "done" looks like at each milestone.

The plan assumes a founding team of 1-3 engineers working full-time.

## Architectural Decisions (Resolved Here)

These were left open in earlier documents. They are resolved now.

### Language and runtime

TypeScript end-to-end for v1. Node.js for CLI and engine. React + Vite for the governance web UI.

Why: iteration speed matters more than runtime performance at this stage. TypeScript gives one language across CLI, engine, and UI. Rewriting performance-critical paths in Rust or Go is a valid later optimization, not a v1 concern.

### Governance surface

Local web app served on localhost by the engine process.

Why: no native app distribution complexity, cross-platform from day one, fast to iterate, and the CLI can auto-launch it. A hosted/cloud version can come later without rewriting the frontend.

### Execution isolation

Git worktree per task. Each task runs in a clean worktree branched from the user's current state. Checkpoints are commits on the task branch. Rollback is git reset to a checkpoint commit.

Why: git is the universal state management tool developers already trust. Worktrees provide real filesystem isolation without containers. Checkpoint/rollback becomes a git operation, which is both robust and inspectable.

### Local database

SQLite for all local state: tasks, plans, steps, checkpoints, artifacts, memory.

Why: no server dependency, no setup friction, portable, fast for local-first use. The entire system runs without network except for LLM API calls.

### LLM integration

Direct API calls to one strong reasoning model (Claude or GPT-4-class) for planning and complex edits. A fast/cheap model for summarization, rationale, and low-stakes classification. Routing is config-based: a simple decision layer based on operation type, not a learned classifier.

Why: model routing is important for cost efficiency but should not be a research project in v1. Start with explicit rules (plan = strong model, summarize = fast model, grep/lint/test = no model) and refine from usage data.

### Deterministic tool layer

The system must have a set of non-LLM tools it calls directly for cheap operations:

- ripgrep for code search
- tree-sitter or similar for symbol extraction
- git for history, blame, diff
- the project's own test runner
- the project's own linter/type checker

These are first-class capabilities, not fallbacks. The orchestration engine decides what can be handled deterministically before invoking any model.

### Memory (scoped for v1)

Two tiers:

1. **Repo profile** (required for v1): generated on first run, updated periodically. Contains: directory structure, module map, language/framework detection, test patterns, naming conventions, key dependency list. Stored as structured data in SQLite. This powers the magic moment.

2. **Task history** (v1.1, not blocking): outcomes and patterns from past tasks on the same repo. Enables cross-task learning. Deferred to avoid scope creep, but the schema should accommodate it from the start.

## Milestone Sequence

### Milestone 0: Skeleton (Week 1-2)

**Goal:** Prove the CLI-to-LLM-to-plan loop works.

Build:
- CLI entry point: `steward run "fix the failing test in auth module"`
- Repo scanner: reads directory tree, detects language/framework, finds test files
- LLM call: sends task + repo context to reasoning model, gets back a structured plan
- Plan display: prints the plan to terminal with affected files, risk level, proposed approach

Done when:
- A user can type `steward run` in a real repo
- The system returns a plausible plan in the terminal
- The plan references real files and real test names from the repo

This milestone is about proving the intake-to-plan path works against real repos, not about execution quality.

Technical deliverables:
- `steward` CLI scaffold (Node.js, TypeScript)
- Repo scanner module
- LLM client with structured output parsing
- Plan data model (Task, Plan, Step as TypeScript types and SQLite tables)
- Basic prompt templates for planning

### Milestone 1: Core Loop (Week 3-5)

**Goal:** Complete the task intake → plan → execute → verify → review cycle in the terminal.

Build:
- Git worktree creation per task
- Execution engine: applies code edits proposed by the LLM in the worktree
- Deterministic tool integration: ripgrep, git blame, test runner invocation
- Verification runner: runs tests/lint after edits, captures output
- Checkpoint system: commits worktree state at key points with metadata
- Terminal-based review: shows diff, rationale, and test results
- Rollback: resets to a named checkpoint

Done when:
- A user can give the system a failing test
- The system plans, edits code, runs the test, and reports the result
- The user can see what changed and why
- The user can roll back to the pre-edit state
- The whole loop runs against a real codebase

This is the most important milestone. If the core loop does not feel right here, nothing else matters.

Technical deliverables:
- Git worktree manager
- Code edit applicator (LLM-proposed edits applied to files)
- Tool executor (shell commands with capture)
- Checkpoint manager (git commit + SQLite metadata)
- Rollback command
- Terminal review output (diff + rationale + test status)
- Retry/adjust loop (if test still fails, system can iterate once)

Key risk:
- Edit quality. The LLM may produce bad patches. The system needs to handle partial failures gracefully: roll back the bad edit, report what failed, and let the user decide.

### Milestone 2: Governance Surface (Week 6-8)

**Goal:** Replace terminal review with the local web UI. This is where the product starts to feel like a product.

Build:
- Local web server: Express or Fastify, serves React app on localhost
- Auto-launch: CLI opens browser when a task reaches a review point
- Task view: shows task description, constraints, status
- Plan view: shows proposed plan with affected files, risk level, scope
- Checkpoint timeline: visual timeline of checkpoints with expandable details
- Diff viewer: per-file diff with rationale annotations
- Review actions: approve, rollback to checkpoint, request revision, stop
- Test/check results panel

Done when:
- The full task-to-review flow works through the web UI
- A user can approve, roll back, or revise from the browser
- The experience is clearly better than reading terminal output

Technical deliverables:
- Web UI scaffold (React + Vite + Tailwind or similar)
- REST API between engine and UI
- Real-time task status updates (SSE or WebSocket)
- Diff rendering component
- Checkpoint timeline component
- Plan review component with approve/edit/reject actions

Key risk:
- The web UI may feel disconnected from the repo/editor. Mitigation: make it fast, make it contextual (show real file paths, real test names, real git info), and make transitions from CLI to browser seamless.

### Milestone 3: Memory and Proportional Governance (Week 9-11)

**Goal:** Make the system smarter across runs and proportional to task risk.

Build:
- Repo profile generator: runs on first use, produces structured repo knowledge
- Profile persistence: stored in SQLite, loaded on every task
- Convention detection: identifies naming patterns, test structure, common import patterns
- Repo profile display: user can inspect and edit what the system "knows"
- Proportional governance: task risk classifier (small/medium/large based on file count, test presence, change scope) controls plan detail, checkpoint frequency, and rationale depth
- Failure UX: when the system is wrong or stuck, it communicates clearly rather than producing confident garbage

Done when:
- Second run on the same repo is visibly faster and more grounded than the first
- Small tasks get light plans; larger tasks get fuller governance
- The user can see and correct the system's repo knowledge
- When the system fails or is uncertain, the UX is honest and recoverable

Technical deliverables:
- Repo profiler (structure, language, framework, test patterns, conventions)
- SQLite memory schema with profile and per-repo storage
- Risk classifier (heuristic-based: file count, test coverage signals, change scope)
- Governance scaling logic (plan detail, checkpoint frequency, rationale depth tied to risk level)
- Failure/uncertainty reporting in both CLI and web UI
- Memory inspection and editing UI

Key risk:
- Memory may hallucinate patterns or become stale. Mitigation: ground all memory in evidence (file paths, examples), make it editable, and show confidence.

### Milestone 4: Handoff and Distribution (Week 12-14)

**Goal:** Complete the PR handoff, add editor entry point, and package for first external users.

Build:
- PR handoff: generates branch name, commit message, PR title/body with rationale summary, checks run, known limitations
- Git integration: creates branch, commits, optionally pushes (with user confirmation)
- VS Code extension: simple command "Run with Steward" that passes selected context to CLI
- Installation: npm package or standalone binary (pkg or similar)
- First-run experience: `steward init` scans repo, generates profile, explains what it found

Done when:
- A user can go from task to PR-ready branch with one command
- The PR description includes rationale, checks, and known limitations
- A VS Code user can trigger Steward from the editor
- Someone outside the founding team can install and use the product

Technical deliverables:
- PR generator (title, body, summary, evidence)
- Git branch/commit/push workflow
- VS Code extension scaffold
- npm or binary packaging
- First-run onboarding flow
- README and minimal docs

Key risk:
- Installation friction. Mitigation: single command install, minimal dependencies, clear first-run output. If a user can't go from install to first plan in under 3 minutes, something is wrong.

## Dogfood Checkpoints

These are non-negotiable internal quality gates.

**Week 4-5:** Founders must use the system on their own repo for real tasks, even if the UI is terminal-only. If the core loop doesn't feel trustworthy at this point, stop and fix it before building the web UI.

**Week 8:** At least 3 complete task-to-review flows through the web UI on real codebases. If any of them feel like the system is doing ceremony instead of helping, simplify.

**Week 11:** Demonstrate the magic moment: second run on a repo should visibly show the system "already knows" the codebase. If memory doesn't feel real, it's not ready.

**Week 13:** Someone outside the founding team installs, runs against their repo, and completes a task without live support. If they can't, the first-run experience needs work.

## What Ships as V1

V1 is the state at the end of week 14, after external dogfooding.

It includes:
- CLI entry point (`steward run`, `steward init`)
- Local web governance surface
- VS Code extension (basic)
- One workflow: task to reviewable PR with plan, checkpoints, rationale, and rollback
- Repo profile with persistence
- Proportional governance
- PR handoff with rationale summary
- Deterministic tool routing for cheap operations

It does not include:
- Cloud/hosted version
- Team features
- Billing
- Multiple concurrent tasks
- Deep enterprise controls
- Full cross-task memory learning

## Tech Stack Summary

| Component | Technology | Rationale |
|---|---|---|
| CLI | Node.js + TypeScript | Fast iteration, same language as UI |
| Engine | Node.js process | Orchestrates tools, LLM calls, git ops |
| Web UI | React + Vite | Lightweight, fast dev cycle |
| Database | SQLite | Local-first, no setup, portable |
| Execution isolation | Git worktrees | Real FS isolation, trusted by devs |
| Checkpoints | Git commits + SQLite metadata | Robust, inspectable, rollback = git reset |
| LLM | Anthropic/OpenAI API | Strong model for planning, fast model for summarization |
| Code search | ripgrep | Fast, deterministic, no tokens |
| Symbol analysis | tree-sitter (optional v1) | Language-aware structure, defer if scope-heavy |
| Test/lint runner | User's own toolchain | Deterministic, trusted |
| Editor extension | VS Code Extension API | Largest editor market share |

## Team Shape

For the prototype phase (14 weeks):

**Must have:**
- 1-2 strong full-stack TypeScript engineers with devtools experience
- Comfort with CLI tooling, git internals, and LLM API integration
- Ability to design interaction flows, not just backend logic

**Helpful but not blocking:**
- Frontend/UX capability for the governance surface
- Experience with VS Code extension development

**Do not hire yet:**
- ML/AI researchers (model improvement is not the v1 bottleneck)
- Enterprise sales or marketing
- Dedicated DevOps (local-first product, no infra to manage)

## Biggest Risks to the Plan

1. **Edit quality is bad enough that the loop feels broken.** The system will sometimes produce wrong fixes. If the failure UX is poor (confident garbage, no way to recover), the product fails the trust test. Prioritize failure honesty over completion rate.

2. **The web UI feels disconnected from the real workflow.** If switching from editor/terminal to browser feels like friction, users won't do it. The transition must be instant and contextual. If this doesn't work, fall back to a rich terminal UI (TUI) and defer the web surface.

3. **Repo profiling is too slow or too shallow.** If first-run profiling takes minutes, users will not wait. If it's too shallow, the magic moment doesn't happen. Target: profile generation under 30 seconds for a 100k-line repo, and accurate enough to identify the right module and test file 80% of the time.

4. **Scope creep toward general IDE features.** The temptation will be to add autocomplete, inline editing, chat, and other editor features. Resist. V1 is a task runner with governance, not an IDE. Every feature should serve the task-to-PR loop or be cut.

## Weekly Rhythm

- Monday: plan the week against the current milestone
- Daily: ship something testable
- Friday: run the product against a real task on a real repo and note what breaks
- Each milestone boundary: decide whether to proceed or fix

## Summary

| Milestone | Weeks | Core Deliverable | Gate |
|---|---|---|---|
| M0: Skeleton | 1-2 | CLI + repo scan + LLM plan | Plausible plan on a real repo |
| M1: Core Loop | 3-5 | Plan + execute + verify + rollback | Complete failing-test-to-fix cycle |
| M2: Governance UI | 6-8 | Web-based plan review and checkpoint timeline | Full flow through browser |
| M3: Memory + Proportional | 9-11 | Repo profile + risk-scaled governance | Second run is visibly smarter |
| M4: Handoff + Distribution | 12-14 | PR generation + VS Code + packaging | External user completes a task |

## Related Documents

- [Founder memo](founder-memo.md)
- [V1 product spec](v1-product-spec.md)
- [Strategy transcript](ai-ide-strategy-transcript.md)
- [Market pain map](ai-ide-market-pain-map.md)
- [Enterprise and startup risks](ai-generated-code-enterprise-startup-risks.md)
- [Wedge decision](startup-vs-enterprise-wedge-decision.md)
