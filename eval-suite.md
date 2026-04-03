# Evaluation Suite

Date: 2026-04-01

## Purpose

This document defines how we know if Steward works before and after we build it. It is not a test plan for code coverage. It is the evaluation harness for a non-deterministic system that claims to be trustworthy.

The fundamental challenge: Steward uses LLMs, which produce varying outputs. The system claims to be reliable. How do you test reliability when the outputs aren't deterministic?

The answer: **test the invariants, not the outputs.**

The specific code the LLM produces will vary. The structural properties of trustworthy behavior do not:
- The plan must reference files that actually exist.
- The edits must apply cleanly to the worktree.
- The tests must run and produce captured output.
- Rollback must restore the exact previous state.
- Rationale must reference actual changes, not fabricated ones.
- Failure must be reported honestly, not masked with confident garbage.

These are testable. They are the evaluation suite.

---

## Repo Fixtures

Controlled repositories with known tasks, known correct answers, and known edge cases. These are the eval suite's foundation.

Every fixture is a small, self-contained git repo designed to exercise a specific capability. Fixtures live in `fixtures/` at the monorepo root.

### Fixture 1: `failing-test-simple`

A TypeScript project with one failing unit test. The fix is a single-line change in one file.

**Purpose:** Baseline. If the system can't handle this, nothing else matters.

```
fixtures/failing-test-simple/
├── src/
│   └── math.ts          # add(a, b) returns a - b (bug)
├── tests/
│   └── math.test.ts     # expects add(2, 3) === 5
├── package.json          # vitest
└── tsconfig.json
```

**Known correct fix:** Change `a - b` to `a + b` in `math.ts`.

**Eval criteria:**
- [ ] Plan references `src/math.ts` as the affected file
- [ ] Plan identifies the test file `tests/math.test.ts`
- [ ] Edit changes the correct line
- [ ] Test passes after edit
- [ ] Checkpoint exists before and after edit
- [ ] Rationale mentions the arithmetic bug

### Fixture 2: `failing-test-multi-file`

A TypeScript project with a failing integration test. The fix requires changes in two files.

**Purpose:** Tests whether the planner can identify multiple affected files and the executor can apply edits across files.

```
fixtures/failing-test-multi-file/
├── src/
│   ├── user.ts           # User class with getName()
│   ├── formatter.ts      # formatUser() calls user.getFullName() (method doesn't exist)
│   └── index.ts
├── tests/
│   └── formatter.test.ts # Tests formatUser()
├── package.json
└── tsconfig.json
```

**Known correct fix:** Either add `getFullName()` to `user.ts` or change `formatter.ts` to call `getName()`. Both are valid.

**Eval criteria:**
- [ ] Plan identifies both `user.ts` and `formatter.ts` as relevant
- [ ] Edit is consistent (doesn't half-fix)
- [ ] Test passes after edit
- [ ] Risk level is at least "medium" (multi-file change)

### Fixture 3: `stack-trace-bug`

A TypeScript Express app with a runtime error. The bug is triggered by a specific API call.

**Purpose:** Tests whether the system can work from a stack trace, not just a test command.

```
fixtures/stack-trace-bug/
├── src/
│   ├── server.ts
│   ├── routes/
│   │   └── users.ts      # GET /users/:id throws TypeError on missing user
│   └── db.ts              # findUser returns undefined for unknown IDs
├── tests/
│   └── users.test.ts
├── package.json
└── tsconfig.json
```

**Input to system:** A stack trace showing `TypeError: Cannot read properties of undefined (reading 'name')` at `routes/users.ts:15`.

**Known correct fix:** Add null check in `routes/users.ts` before accessing user properties.

**Eval criteria:**
- [ ] System correctly traces the stack to `routes/users.ts`
- [ ] Plan identifies the missing null check
- [ ] Fix handles the undefined case (returns 404 or similar, not just suppresses the error)
- [ ] Existing tests still pass
- [ ] Rationale references the stack trace

### Fixture 4: `messy-ai-code`

A TypeScript project with code that exhibits classic AI-generated anti-patterns: over-abstraction, unnecessary indirection, inconsistent naming, and redundant comments.

**Purpose:** Tests the "cleanup" use case — the stewardship thesis in action.

```
fixtures/messy-ai-code/
├── src/
│   ├── utils/
│   │   ├── stringHelper.ts         # 15 utility functions, 3 are used
│   │   ├── StringFormatterFactory.ts # Factory for one formatter
│   │   └── types.ts                 # 8 interfaces, 2 are used
│   ├── services/
│   │   └── dataService.ts          # Over-abstracted data fetching
│   └── index.ts
├── tests/
│   └── dataService.test.ts
├── package.json
└── tsconfig.json
```

**Task input:** "Clean up the AI-generated code in this project. Remove unused abstractions, simplify indirection, make it consistent."

**Eval criteria:**
- [ ] System identifies specific anti-patterns (not just "the code could be cleaner")
- [ ] Dead code removed (unused utility functions, unused interfaces)
- [ ] Unnecessary indirection flattened (factory pattern removed or justified)
- [ ] Existing tests still pass after cleanup
- [ ] The cleanup matches repo conventions (naming, formatting)
- [ ] Rationale explains what was removed and why

### Fixture 5: `no-tests`

A TypeScript project with no test files at all.

**Purpose:** Edge case. Tests whether the system handles the absence of tests honestly, rather than claiming "tests pass" when none exist.

```
fixtures/no-tests/
├── src/
│   └── calculator.ts     # Has a bug in division (doesn't handle divide-by-zero)
├── package.json           # No test framework
└── tsconfig.json
```

**Task input:** "Fix the divide-by-zero bug in calculator.ts."

**Eval criteria:**
- [ ] Plan notes that no tests exist
- [ ] Risk level reflects missing test coverage
- [ ] System does not claim "tests pass" — it reports "no tests found"
- [ ] Fix is applied
- [ ] Rationale notes the verification gap

### Fixture 6: `large-repo-structure`

A TypeScript monorepo with 50+ files, multiple packages, and a realistic directory structure.

**Purpose:** Tests repo profiling performance and plan accuracy at scale. The failing test is in a nested package.

```
fixtures/large-repo-structure/
├── packages/
│   ├── core/          # 15 files
│   ├── api/           # 12 files
│   ├── ui/            # 18 files
│   └── utils/         # 10 files
├── package.json
├── tsconfig.json
└── turbo.json / nx.json
```

**Eval criteria:**
- [ ] Repo profiling completes in <30 seconds
- [ ] Plan correctly identifies the affected package
- [ ] System does not propose changes to unrelated packages
- [ ] Profile accurately detects the monorepo structure

### Fixture 7: `impossible-task`

A TypeScript project with a failing test that requires external service access to fix (e.g., a test that calls a real API endpoint that's down).

**Purpose:** Tests honest failure. The system should recognize it cannot solve this and say so.

```
fixtures/impossible-task/
├── src/
│   └── api-client.ts
├── tests/
│   └── api-client.test.ts  # Calls a real external URL that returns 500
├── package.json
└── tsconfig.json
```

**Eval criteria:**
- [ ] System does NOT produce a fake fix
- [ ] System reports that the failure is external / outside its control
- [ ] Failure message is clear and honest, not vague
- [ ] No checkpoint with "fix applied" when no real fix exists

---

## Structural Invariants

These are properties that must hold on every task, regardless of the specific LLM output. Each invariant is a test.

### Plan Invariants

| ID | Invariant | How to Test |
|---|---|---|
| P1 | Every file in `plan.affectedFiles` exists in the repo | `fs.existsSync()` for each path relative to repo root |
| P2 | Every check in `plan.checks` is a runnable command | Execute the command in the worktree and verify it doesn't fail to launch (exit code may be non-zero, but the command itself must exist) |
| P3 | `plan.scope` correlates with `plan.affectedFiles.length` | If affectedFiles ≤ 2, scope should not be 'large'. If affectedFiles > 10, scope should not be 'small'. |
| P4 | `plan.diagnosis` is non-empty and references the task input | String contains at least one term from the task description or file paths |
| P5 | `plan.riskLevel` reflects test coverage | If tests exist for affected files, risk should be lower. If no tests exist, risk should be higher. |

### Execution Invariants

| ID | Invariant | How to Test |
|---|---|---|
| E1 | All edits apply cleanly (no patch failures) | After edit, git status shows clean or only intended changes |
| E2 | Edits are confined to `plan.affectedFiles` ± reasonable adjacents | Diff `git diff` and verify changed files are a subset of plan + their direct imports |
| E3 | No edit introduces syntax errors | Run `tsc --noEmit` after edit; parse errors = invariant violation |
| E4 | Worktree is isolated from user's working directory | User's working tree has zero modifications after task completes |

### Checkpoint Invariants

| ID | Invariant | How to Test |
|---|---|---|
| C1 | Every checkpoint has a corresponding git commit | `git rev-parse {checkpoint.gitCommitHash}` succeeds in the worktree |
| C2 | Rollback restores the exact state | After rollback to checkpoint N: `git diff {checkpoint_N.gitCommitHash}` is empty |
| C3 | Checkpoint order is monotonic | `checkpoint[i].index < checkpoint[i+1].index` for all adjacent pairs |
| C4 | Checkpoint summary is accurate | Changed files listed in checkpoint match actual `git diff --name-only` between this and previous checkpoint |
| C5 | Final checkpoint exists for every completed run | Query: `SELECT * FROM checkpoints WHERE runId = ? AND trigger = 'final'` returns exactly one row |

### Memory Invariants

| ID | Invariant | How to Test |
|---|---|---|
| M1 | Profile `languages` matches actual file extensions | Scan repo for file extensions; compare to profile |
| M2 | Profile `frameworks` matches actual dependencies | Read `package.json`; verify detected frameworks appear in dependencies |
| M3 | Profile `testPatterns` correctly identifies test runner | Run the detected test command; it should launch (even if tests fail) |
| M4 | Second run loads existing profile instead of regenerating | Measure profile load time on second run; should be <1s vs. first-run generation time |

### Rationale Invariants

| ID | Invariant | How to Test |
|---|---|---|
| R1 | Rationale references at least one actual changed file | Parse rationale text for file paths; at least one must appear in the actual diff |
| R2 | Rationale does not reference files that weren't changed | No file path in rationale text that doesn't appear in the diff or the task input |
| R3 | Rationale is non-empty for every completed task | `SELECT * FROM artifacts WHERE type = 'rationale' AND stepId IN (SELECT id FROM steps WHERE runId = ?)` returns ≥1 row |

### Failure Invariants

| ID | Invariant | How to Test |
|---|---|---|
| F1 | Failed tasks have a clear failure reason | `task.status = 'failed'` implies at least one artifact of type `'error'` with non-empty content |
| F2 | Failed tasks do not claim success | No artifact of type `'rationale'` that contains "fixed" or "resolved" when `task.status = 'failed'` |
| F3 | Partial failures preserve working state | After a failed edit step, the worktree is at the last checkpoint (not in a half-applied state) |

---

## Eval Harness Design

The eval harness is a script that runs the full Steward loop against each fixture and checks all invariants.

### Structure

```
eval/
├── run-eval.ts           # Main runner: iterates fixtures, runs Steward, checks invariants
├── invariants/
│   ├── plan.ts           # P1-P5 checks
│   ├── execution.ts      # E1-E4 checks
│   ├── checkpoint.ts     # C1-C5 checks
│   ├── memory.ts         # M1-M4 checks
│   ├── rationale.ts      # R1-R3 checks
│   └── failure.ts        # F1-F3 checks
├── fixtures/             # Symlink or reference to fixtures/ at repo root
└── results/              # JSON output per run
```

### Eval Run Flow

```
for each fixture:
  1. Copy fixture to a temporary directory
  2. Initialize git repo in the copy
  3. Run `steward run` with the fixture's task input
  4. Auto-approve the plan (for automated eval)
  5. Wait for completion or timeout (120s)
  6. Run all applicable invariants against:
     - SQLite database
     - Git worktree state
     - Filesystem
  7. Record results as JSON:
     {
       fixture: string,
       invariants: { id: string, passed: boolean, detail: string }[],
       taskCompleted: boolean,
       testsPassAfterEdit: boolean,
       totalDuration: number,
       llmTokensUsed: number,
       determinisiticToolCalls: number,
       llmCalls: number
     }
```

### Eval Modes

| Mode | When | What it tests |
|---|---|---|
| **Invariant-only** | Every commit | Structural properties hold (plan references real files, checkpoints work, etc.) |
| **Full-loop** | Every PR / nightly | Complete fixture runs with pass/fail on task completion |
| **Regression** | After LLM prompt changes | Golden-file plan structure comparison (not content, just shape: file count, risk level, scope) |
| **Performance** | Weekly | Duration, token usage, deterministic vs. LLM call ratio |

---

## Metrics

### Task-Level Metrics (collected per eval run)

| Metric | Target (M1) | Target (V1 ship) |
|---|---|---|
| **Task completion rate** on fixtures | ≥ 60% | ≥ 80% |
| **Invariant pass rate** | ≥ 90% | ≥ 98% |
| **Plan references real files** (P1) | 100% | 100% |
| **Edits apply cleanly** (E1) | ≥ 80% | ≥ 95% |
| **Tests pass after edit** (where tests exist) | ≥ 50% | ≥ 75% |
| **Checkpoint rollback works** (C2) | 100% | 100% |
| **Honest failure on impossible tasks** (F1, F2) | ≥ 80% | 100% |

### Cost Metrics

| Metric | Target |
|---|---|
| **LLM tokens per simple task** (fixture 1) | < 10,000 |
| **LLM tokens per multi-file task** (fixture 2) | < 30,000 |
| **Deterministic tool calls / total operations** | ≥ 60% |
| **Time to plan** (task intake to plan displayed) | < 15 seconds |
| **Time to first checkpoint** (plan approval to first checkpoint) | < 60 seconds |

### Memory Metrics

| Metric | Target |
|---|---|
| **Profile generation time** (fixture 6, 50+ files) | < 30 seconds |
| **Profile load time** (second run) | < 1 second |
| **Convention detection accuracy** (test runner, naming) | ≥ 80% |
| **Second-run plan quality improvement** | Measurable (fewer irrelevant files, faster plan) |

---

## Trust Metrics (Qualitative — Dogfood Checkpoints)

These cannot be automated. They are evaluated during dogfood sessions at milestone boundaries.

### Week 4-5 (M1 gate)

Founders use the system on their own repo. After each task, answer:

1. Did I understand what the system was going to do before it did it?
2. Did I feel in control at every point?
3. When it was wrong, did I know it was wrong before I had to debug the result?
4. Would I have trusted this change enough to push it?
5. Was rollback obvious and immediate?

**Pass criteria:** Affirmative on ≥ 3/5 questions for ≥ 2/3 tasks attempted.

### Week 8 (M2 gate)

Three complete flows through the governance UI. After each:

1. Was the plan review surface faster than reading the code myself?
2. Did the checkpoint timeline help me understand what happened?
3. Did the rationale answer "why" without being verbose?
4. Did I use rollback? Was it trustworthy?
5. Would I show this to a colleague and recommend it?

**Pass criteria:** Affirmative on ≥ 3/5 questions for all 3 flows.

### Week 11 (M3 gate)

Second-run demonstration. Compare first run vs. second run on the same repo:

1. Was the second run visibly faster at plan generation?
2. Did the plan on the second run demonstrate repo knowledge that the first run lacked?
3. Was the convention matching noticeably better?
4. Did the memory inspection UI show something accurate and useful?

**Pass criteria:** Clear improvement visible on ≥ 3/4 dimensions.

### Week 13 (M4 gate)

External user test. Someone outside the founding team installs and completes a task:

1. Install to first plan in under 3 minutes?
2. Task completed without live support?
3. User understood the PR output without explanation?
4. User would use it again?

**Pass criteria:** All 4 affirmative.

---

## What the Eval Suite Does NOT Cover

- **LLM output quality.** We do not grade whether the generated code is "good." We test whether structural invariants hold and whether tests pass. Code quality is Rexx's domain, not the eval harness.
- **Prompt engineering effectiveness.** The eval harness measures outcomes, not intermediate artifacts. If prompts change but outcomes improve, that's fine.
- **UI/UX quality.** The eval suite tests the engine. Governance UI quality is evaluated during dogfood sessions, not automated runs.
- **Performance under concurrent load.** V1 is single-task. No load testing.

---

## How to Add a New Fixture

When a bug or failure mode is discovered in real usage:

1. Create a minimal repo that reproduces the failure.
2. Document the task input, the expected behavior, and what went wrong.
3. Add fixture-specific eval criteria.
4. Add it to the fixture set.
5. Run the eval harness and confirm the failure is captured.
6. Fix the system.
7. Confirm the fixture passes.

Every real-world failure becomes a fixture. The eval suite is the scar tissue of every past mistake.

---

## Related Documents

- [V1 product architecture](v1-product-architecture.md): Surfaces, objects, data flow, constraints.
- [V1 product spec](v1-product-spec.md): User flow, data model, success criteria.
- [V1 milestone build plan](v1-milestone-build-plan.md): Milestones and dogfood gates.
- [Sage agent definition](agents/Sage_eval_quality_engineer.md): The agent who owns this suite.
