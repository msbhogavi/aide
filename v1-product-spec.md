# V1 Product Spec

Date: 2026-04-01

## Overview

V1 is a repo-aware AI task runner that takes a concrete software task and drives it to a reviewable change with proportional governance. The product is optimized for engineers who already use AI but do not trust raw generated output in production codebases.

## Primary Use Cases

- Failing test to fix.
- Bug from error message or stack trace.
- Clean up / refactor messy AI-generated code already in the repo.

These are different inputs to the same core loop. They share one workflow.

## Core Promise

A user can hand the system a concrete coding task and get back a bounded, inspectable result with:

- proposed plan
- code changes
- verification results
- rationale
- checkpoints / rollback
- PR-ready summary

## Primary Surfaces

### Entry point (lightweight)

- CLI: `steward run`
- Editor command: "Run with Steward"

### Governance surface (main product)

- Desktop app or local web app.
- Opens automatically when a task begins or reaches a review point.
- Shows plan, progress, checkpoints, evidence, and final handoff.

This keeps the user in familiar tools at the start, but moves the important trust interactions into a dedicated surface.

## User Flow

### 1. Task Intake

User provides one of:

- failing test / test command
- stack trace / error log
- issue text / bug description
- selected diff or files to clean up

System asks for only missing essentials:

- repo root
- task objective
- optional constraints (e.g., "don't touch API surface," "no new deps")

### 2. Repo Grounding

System inspects:

- repo structure
- relevant files
- tests
- conventions
- recent related changes if available

Output to user:

- short task understanding
- affected area guess
- confidence / risk note

### 3. Plan Proposal

System proposes a bounded plan:

- what it thinks is wrong
- files likely to change
- checks it will run
- risk level
- expected scope

User actions:

- approve
- edit constraints
- reject

Small tasks get a light plan. Large / risky tasks get a fuller plan.

### 4. Execution

System performs work in steps:

- inspect files
- modify code
- run deterministic checks
- adjust if needed

The system should prefer deterministic tools for cheap operations and only use expensive agent reasoning when necessary.

### 5. Checkpoints

Checkpoints are created:

- before first edit
- after meaningful code changes
- before risky operations
- at final handoff

Each checkpoint contains:

- changed files
- summary of what changed
- why it changed
- test / check status
- rollback option

### 6. Review

User sees:

- diff summary
- rationale by change cluster
- test results
- unresolved risks
- optional deeper drill-down into per-file edits

User actions:

- accept all
- roll back to checkpoint
- request revision
- stop and keep partial work

### 7. Handoff

Final output includes:

- PR title / body draft
- concise summary
- checks run and results
- known limitations / follow-ups

## Proportional Governance

This is a core v1 behavior.

**Low-risk / small task:**

- one-line plan
- minimal checkpointing
- quick review
- fast execution

**Higher-risk / multi-file task:**

- fuller plan
- multiple checkpoints
- explicit rationale
- stronger verification

The user should feel "appropriately assisted," not "forced through ceremony."

## Magic Moment

V1 should optimize for this moment:

**"It already understood my repo and gave me a safe, reviewable plan before changing anything."**

Why this one:

- it combines memory, trust, and risk reduction
- it is visible early in the experience
- it differentiates from raw code generation immediately

Secondary moments:

- rollback of one checkpoint without losing all progress
- code that matches repo conventions automatically

## Inputs

V1 accepts:

- natural-language task description
- shell command for failing test
- pasted stack trace / log
- file paths or selected diff to clean up

V1 does not require:

- long prompt engineering
- manual repo explanation every run

## Outputs

V1 produces:

- task record
- plan
- checkpoint timeline
- code diff
- verification evidence
- final handoff summary
- PR-ready description

## System Capabilities

### Required in v1

- repo inspection
- task planning
- code editing
- deterministic command execution
- checkpoint creation and rollback
- test / check capture
- persistent repo memory
- rationale generation tied to actual edits

### Not required in v1

- autonomous backlog triage
- multi-task parallel project management
- deep enterprise policy controls
- broad team collaboration surfaces
- cloud sync as a requirement

## V1 Capability Substrate

V1 should not build a generalized capability framework or plugin system. It should introduce a narrow internal capability substrate for the capabilities already needed by the core loop.

The purpose of this substrate is to make capability use:

- explicit
- bounded
- logged
- approval-aware
- reusable across CLI, engine, and later governance UI

This is infrastructure, not the product surface.

### V1 capabilities to model explicitly

- `repo.read_file`
- `repo.search`
- `exec.command`
- `exec.test`
- `file.edit`
- `git.checkpoint.create`
- `git.rollback`

These are the minimum capabilities that should flow through a shared invocation path in v1.

### Capability rules

Each capability definition should include:

- capability name
- purpose
- scope boundary
- approval class
- required logging fields
- rollback behavior when applicable

### Approval classes

V1 uses three approval classes:

- `implicit`: allowed after task start for bounded read/search operations
- `plan-gated`: allowed only after the user approves the plan
- `explicit`: requires direct user action, such as rollback

### Invocation contract

All capability invocations in v1 should go through a single internal wrapper that records:

- task id
- run id
- step id when applicable
- capability name
- target
- timestamp
- duration
- outcome

This wrapper should also enforce scope and approval rules before execution.

### Scope boundaries

V1 scope should stay narrow:

- repo reads and search are limited to the repo root or task worktree
- file edits are limited to approved files in the task worktree
- command execution is limited to allowlisted deterministic commands
- rollback is limited to task checkpoints only

### Non-goals for the capability substrate

V1 does not need:

- user-configurable policies
- plugin registration
- external integration permissions
- enterprise RBAC
- arbitrary shell execution

The goal is only to standardize and govern the capabilities already required by the first trustworthy loop.

## Data Model

Core entities:

- `Repo`: repository root, metadata, memory reference
- `Task`: user request + constraints + status
- `Plan`: bounded proposed approach
- `Step`: execution unit with evidence
- `Checkpoint`: restorable state + summary
- `Artifact`: logs, diffs, test results, notes
- `Run`: execution session linking task to steps
- `Memory`: durable repo-specific knowledge

## Definition of Done for V1

V1 is shipped when a user can:

1. Start from CLI / editor.
2. Hand in a failing test, stack trace, or cleanup task.
3. Review a proposed plan.
4. Let the system execute bounded changes.
5. Inspect checkpoints and rationale.
6. Roll back if needed.
7. Receive a PR-ready summary.

And the experience must be clearly better than raw agent use on:

- trust
- inspectability
- maintainability
- context reuse

## Success Criteria

### Qualitative

- users say they feel in control
- users understand what changed and why
- users trust the system on production tasks more than raw AI coding tools

### Quantitative

- repeat usage on the same repo
- reduced prompt / context length over time
- successful task completion with verification
- rollback used and valued, not ignored

## Main Risks

1. **Too much workflow overhead.** Mitigation: proportional governance.
2. **Not enough visible differentiation from editor agents.** Mitigation: emphasize repo understanding, checkpoints, rollback, rationale.
3. **Memory becomes noisy or untrustworthy.** Mitigation: grounded, editable memory tied to evidence.

## Related Documents

- [Founder memo](founder-memo.md)
- [Strategy transcript](ai-ide-strategy-transcript.md)
- [Market pain map](ai-ide-market-pain-map.md)
- [Enterprise and startup risks](ai-generated-code-enterprise-startup-risks.md)
- [Wedge decision](startup-vs-enterprise-wedge-decision.md)
