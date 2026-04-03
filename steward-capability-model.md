# Steward Capability Model

Date: 2026-04-01

## Purpose

This document defines the system-access capabilities Steward needs, the boundaries around those capabilities, and how those capabilities are governed.

The goal is not to mimic Claude Code, OpenHands, or similar systems feature-for-feature. The goal is to make clear:

- what Steward can do
- what Steward cannot do
- what requires explicit user approval
- what must always be logged, attributable, and reversible

The key principle is:

**Capabilities are the substrate. Stewardship is the product.**

Steward is not just an agent with shell access. It is a governed execution system for software work.

## Design Principles

### 1. Deterministic first

If a task can be completed by deterministic tooling, Steward should do that before invoking an LLM.

Examples:

- grep
- file listing
- git diff
- test execution
- lint/type-check execution

### 2. Bounded scope

Every capability must operate within a known scope:

- repo root
- task worktree
- explicit file set when possible
- explicit command or command class

Steward should avoid broad, open-ended actions when a narrower action is available.

### 3. Provenance by default

Every meaningful action must be attributable to:

- task
- run
- step
- capability used
- target files or command
- outcome

### 4. Reviewability over invisibility

Steward should not optimize for hidden autonomy.

The system should make it easy to inspect:

- what it read
- what it changed
- what it ran
- why it did so

### 5. Reversibility where possible

Any state-changing capability must have a rollback or recovery story.

For v1, git worktrees and checkpoints are the primary rollback mechanism.

### 6. Proportional governance

Small, low-risk tasks should not require the same approval burden as larger or riskier ones.

Governance should scale with:

- change scope
- verification availability
- command risk
- filesystem risk

## Capability Categories

Steward capabilities fall into six categories:

1. Repo inspection
2. Deterministic execution
3. File mutation
4. Git/state management
5. Reasoning and planning
6. Handoff and packaging

Each category is defined below with v1 scope and later expansion paths.

## Capability Matrix

### 1. Repo Inspection

These capabilities allow Steward to understand the codebase without modifying it.

#### `repo.scan`

Purpose:

- inspect repo structure
- detect languages/frameworks
- find package manifests and test configuration

Scope:

- repo root only

Approval:

- implicit in task start

Logging:

- always logged as part of task grounding

Rollback:

- not applicable

V1:

- yes

#### `repo.read_file`

Purpose:

- read file contents for planning, grounding, rationale, or verification context

Scope:

- repo root and task worktree only
- size-limited in v1

Approval:

- implicit for files selected by deterministic grounding
- broader reads should be logged and explainable

Logging:

- log file path and reason for read

Rollback:

- not applicable

V1:

- yes

#### `repo.search`

Purpose:

- grep for symbols, patterns, strings, and candidate files

Scope:

- repo root and task worktree only

Approval:

- implicit

Logging:

- log query and result count

Rollback:

- not applicable

V1:

- yes

#### `repo.symbols`

Purpose:

- extract structural information such as exports, functions, classes, or test names

Scope:

- repo root and task worktree only

Approval:

- implicit

Logging:

- log the symbol extraction request and target files

Rollback:

- not applicable

V1:

- optional / partial

Later:

- deeper language-aware parsing

### 2. Deterministic Execution

These capabilities run non-LLM tooling inside the repo or task worktree.

#### `exec.test`

Purpose:

- run the project test command or a targeted test command

Scope:

- task worktree only in v1

Approval:

- implicit after plan approval

Logging:

- command, cwd, exit code, duration, captured output

Rollback:

- not applicable

V1:

- yes

#### `exec.lint`

Purpose:

- run linting or type-checking commands

Scope:

- task worktree only

Approval:

- implicit after plan approval

Logging:

- command, cwd, exit code, duration, captured output

Rollback:

- not applicable

V1:

- partial / when detected

#### `exec.command`

Purpose:

- run bounded deterministic shell commands needed for grounding or verification

Examples:

- `git status`
- `git diff`
- `npm test`
- `vitest run`

Scope:

- allowlisted command classes only in v1
- task worktree preferred

Approval:

- implicit for allowlisted commands in the approved plan
- explicit for anything outside the allowlist

Logging:

- full command, cwd, exit code, duration, captured output

Rollback:

- not applicable

V1:

- yes, but constrained

Later:

- richer execution policies

### 3. File Mutation

These capabilities change code or configuration.

#### `file.edit`

Purpose:

- apply bounded changes to existing files

Scope:

- task worktree only
- explicit target files from the approved plan

Approval:

- requires approved plan

Logging:

- target file, diff summary, step rationale

Rollback:

- via checkpoint reset

V1:

- yes

#### `file.create`

Purpose:

- create new files needed for a change

Scope:

- task worktree only
- explicit relative path within repo

Approval:

- requires approved plan
- should be surfaced clearly in review

Logging:

- created path, file type, rationale

Rollback:

- via checkpoint reset

V1:

- limited

#### `file.delete`

Purpose:

- remove files as part of a change

Scope:

- task worktree only

Approval:

- explicit confirmation recommended even after plan approval

Logging:

- deleted path, rationale, checkpoint reference

Rollback:

- via checkpoint reset

V1:

- no, except possibly generated temporary files Steward owns

Later:

- guarded support

### 4. Git and State Management

These capabilities manage safe execution state.

#### `git.worktree.create`

Purpose:

- create isolated task execution environment

Scope:

- repo-local `.steward-worktrees/`

Approval:

- implicit after plan approval

Logging:

- branch name, path, base commit

Rollback:

- worktree removal or discard

V1:

- yes

#### `git.checkpoint.create`

Purpose:

- snapshot task state before and after meaningful edits

Scope:

- task branch only

Approval:

- implicit within execution loop

Logging:

- checkpoint id, commit hash, reason, changed files

Rollback:

- rollback target itself

V1:

- yes

#### `git.rollback`

Purpose:

- restore task worktree to a prior checkpoint

Scope:

- task worktree and task branch only

Approval:

- explicit user action in review flow

Logging:

- source checkpoint, destination checkpoint, timestamp

Rollback:

- user may rollback again to a later checkpoint if preserved

V1:

- yes

#### `git.handoff`

Purpose:

- prepare branch, commit message, and PR summary

Scope:

- task branch only

Approval:

- explicit user approval at handoff

Logging:

- branch name, commit hash, generated summary

Rollback:

- branch can be discarded before push

V1:

- partial

### 5. Reasoning and Planning

These are the LLM-mediated capabilities.

#### `reason.plan`

Purpose:

- convert task + repo evidence into a bounded proposed plan

Scope:

- grounded only in retrieved repo context and task input

Approval:

- user must approve or revise before mutation

Logging:

- prompt inputs summary, model used, token usage, plan output, validation warnings

Rollback:

- not applicable

V1:

- yes

#### `reason.edit_strategy`

Purpose:

- generate the concrete edit operations for approved files

Scope:

- approved file set and task worktree only

Approval:

- implicit within approved plan

Logging:

- model used, target files, rationale summary

Rollback:

- via checkpoint reset after application

V1:

- yes

#### `reason.summarize`

Purpose:

- summarize diffs, tests, rationale, and handoff artifacts

Scope:

- task artifacts only

Approval:

- implicit

Logging:

- model used, artifact inputs

Rollback:

- not applicable

V1:

- yes

### 6. Handoff and Packaging

These capabilities prepare the output for human ownership.

#### `handoff.review_package`

Purpose:

- assemble the user-facing package of:
  - plan
  - checkpoints
  - diff summary
  - rationale
  - verification results
  - warnings

Scope:

- current task only

Approval:

- implicit, but shown to user before accept

Logging:

- generated package version for the task

Rollback:

- user may reject or rollback from review

V1:

- yes

#### `handoff.pr_summary`

Purpose:

- generate a PR title/body and known limitations summary

Scope:

- current task only

Approval:

- explicit at handoff

Logging:

- generated title/body artifacts

Rollback:

- editable before use

V1:

- yes

## Approval Policy

Approval in Steward is not one global switch. It is capability-sensitive.

### Implicit approval

Allowed after task start or plan approval:

- repo scanning
- file reading
- code search
- allowlisted deterministic commands
- checkpoint creation
- summarization

### Plan-gated approval

Allowed only after user approves the proposed plan:

- creating task worktree
- file edits
- test execution
- lint/type-check execution
- branch preparation

### Explicit step approval

Requires direct user action:

- rollback
- destructive file deletion
- push or external publication
- commands outside the allowlist

## Capability Logging Rules

The following actions must always be logged:

- every shell command
- every file mutation
- every checkpoint
- every rollback
- every LLM plan/edit/summarize call
- every warning produced by validation

The minimum log record should include:

- timestamp
- task id
- run id
- step id when applicable
- capability name
- target
- outcome
- duration

## Capability Boundaries in V1

These are hard boundaries for v1.

### Allowed in v1

- local repo access
- task worktree mutation
- allowlisted shell/test commands
- local git operations
- local SQLite state
- model calls for planning/editing/summarization

### Not allowed in v1

- modifying the user’s main checkout directly
- arbitrary shell access outside approved command classes
- network access to third-party systems other than model providers
- CI mutation
- issue tracker mutation
- cloud storage sync
- destructive deletion of repo files by default

## Trust and Provenance Rules

Capabilities alone do not make Steward useful. Stewardship requires additional rules.

### Rule 1: No silent mutations

If Steward changes a file, the user must be able to see:

- what changed
- why it changed
- which checkpoint contains the change

### Rule 2: No fabricated references

If Steward names a file, symbol, or property in the plan/review package, it must come from grounded evidence or be explicitly labeled as an inference.

### Rule 3: No hidden command execution

Every executed command should be visible in task artifacts.

### Rule 4: No destructive fallback

If Steward cannot safely continue, it should stop, warn, and preserve state rather than attempting risky recovery on its own.

### Rule 5: No fake confidence

Missing verification, missing tests, ambiguous matches, or unsupported repo patterns should surface as warnings, not be hidden.

## Comparison to Claude Code / OpenHands Style Systems

What Steward should share with those systems:

- real filesystem access
- real command execution
- real repo interaction
- code editing capability

What Steward should do differently:

- narrower scope by default
- stronger checkpoint and rollback semantics
- explicit plan gating before mutation
- capability logging as a first-class product feature
- review package centered on ownership handoff, not just task completion

In short:

- Claude Code style systems emphasize capability
- Steward emphasizes capability under governance

## V1 Capability Set

This is the recommended v1 capability set:

- `repo.scan`
- `repo.read_file`
- `repo.search`
- `exec.test`
- `exec.command` (allowlisted only)
- `file.edit`
- `git.worktree.create`
- `git.checkpoint.create`
- `git.rollback`
- `reason.plan`
- `reason.edit_strategy`
- `reason.summarize`
- `handoff.review_package`
- `handoff.pr_summary`

This is enough to prove the core loop without opening unnecessary risk.

## Later Capability Expansion

Only after the v1 trust loop is solid should Steward consider:

- CI read access
- issue tracker read/write
- docs/design artifact read access
- multi-task orchestration
- richer language-aware symbol tooling
- policy-driven command authorization
- team/shared memory

These are expansion paths, not prerequisites.

## Bottom Line

Steward should absolutely have system-access capabilities similar in spirit to tools like Claude Code and OpenHands.

But those capabilities are not the product.

The product is the layer that makes those capabilities:

- bounded
- attributable
- reviewable
- reversible
- worthy of human ownership
