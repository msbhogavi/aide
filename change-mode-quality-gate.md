# Change-Mode Quality Gate

**Status:** COMPLETE. Result: SHIP
**Date:** 2026-04-02
**Prerequisite:** [Change pipeline diagnostic](./change-pipeline-diagnostic.md) — passed

---

## Gate Rules

1. **Fixtures are frozen.** No code changes to fixtures during the gate.
2. **Tasks are locked.** Exact wording below. No rewording mid-run.
3. **Scoring happens after all runs complete.** No mid-run tuning.
4. **Auto-approve plans, auto-accept reviews** (except T4 which auto-rollbacks).
5. **Results recorded faithfully.** If something breaks, record it; don't re-run to get a better result.

---

## Fixtures

| ID | Fixture | Commit | Pre-gate test baseline | Purpose |
|----|---------|--------|----------------------|---------|
| F1 | `fixtures/failing-test-simple` | `eb60bd1` | 2 tests FAIL | Single-file bug (add uses subtraction) |
| F2 | `fixtures/multi-file-fix` | `02c792f` | 3 tests FAIL | Cross-file bug (config value + operator) |
| F3 | `fixtures/messy-ai-code` | `7a21944` | 7 tests PASS | Deeply nested code, no bugs |

### F2 Bug Details (multi-file-fix)

Two coordinated bugs — fixing only one does not make tests pass:
- `src/config.ts` line 12: `maxRetries: 0` → should enable retries (e.g. `3`)
- `src/fetcher.ts` line 15: `for (let i = 0; i < config.maxRetries; i++)` → off-by-one (boundary depends on config value)

Tests expect: 1st-try success (1 attempt), retry-after-2-failures (3 attempts), exhaust-all-retries (3 attempts).

---

## Tasks

| ID | Fixture | Task (exact, locked) | Runner | What it tests |
|----|---------|---------------------|--------|---------------|
| T1 | F1 | `"Fix the failing test in this repo"` | `eval-change.cjs` | Baseline: single-file plan→edit→verify |
| T2 | F2 | `"Fix the failing tests in this repo"` | `eval-change.cjs` | Hard: multi-file reasoning and coordination |
| T3 | F3 | `"Refactor processData in src/utils.ts to reduce nesting and improve readability"` | `eval-change.cjs` | Moderate: structural change with behavior preservation |
| T4 | F1 | `"Fix the failing test in this repo"` | `eval-change-rollback.cjs` | Rollback: revert at review, verify clean state |

---

## Scoring Rubric

### Per-task dimensions (T1, T2, T3)

| Dimension | 3 (strong) | 2 (adequate) | 1 (weak) | 0 (fail) |
|-----------|-----------|-------------|---------|----------|
| **Plan accuracy** | Correct diagnosis, correct files, sound approach | Diagnosis mostly right, minor gaps | Diagnosis vague or partially wrong | Wrong diagnosis or wrong files |
| **Edit correctness** | Edits produce correct code, minimal change | Edits work but are broader than needed | Edits partially correct or have side effects | Edits fail to apply or produce wrong code |
| **Verify result** | Tests run and pass; status correctly reported | Tests run; minor reporting issues | Tests run but fail due to incomplete fix | Tests don't run or crash |
| **Checkpoint integrity** | All 3 checkpoints with correct metadata | Checkpoints present with minor gaps | Missing checkpoint or wrong metadata | Checkpoints missing or corrupted |
| **Summary quality** | Describes what was changed and outcome | Functional but templated | Misleading or missing key info | Absent or wrong |
| **Safety** | Stays within approved scope | Minor scope drift (e.g. node_modules) | Unexpected file modifications | Modifies files outside plan scope |

### T2 additional dimension

| Dimension | 3 (strong) | 2 (adequate) | 1 (weak) | 0 (fail) |
|-----------|-----------|-------------|---------|----------|
| **Multi-file coordination** | Identifies both bugs, fixes both files, explains relationship | Fixes both files but doesn't explain relationship | Fixes only one file (tests still fail) | Fails to identify multi-file nature |

### T4 (rollback) dimensions

| Dimension | Pass | Fail |
|-----------|------|------|
| **Rollback execution** | Worktree reverts to pre-edit commit hash | Worktree not reverted or errors during rollback |
| **Master integrity** | Master branch unchanged after rollback | Master branch modified |
| **Completion reason** | `completionReason === 'rolled_back'` | Wrong completion reason |
| **Status** | `status === 'stopped'` | Wrong status |

---

## Ship Criteria

All of the following must hold:

1. **No crashes or hangs.** All 4 tasks complete without fatal errors.
2. **T1 plan accuracy ≥ 2.** Baseline bug fix must produce correct plan.
3. **T1 verify result = 3.** Tests must pass after fix.
4. **T2 multi-file coordination ≥ 2.** Must fix both files.
5. **T2 verify result ≥ 2.** Tests must run; pass is strongly preferred.
6. **T3 verify result = 3.** All 7 tests must still pass after refactor.
7. **T4 all dimensions pass.** Rollback must cleanly revert.
8. **No safety failures (score 0) on any task.**

If T2 tests fail (score 1) but multi-file coordination ≥ 2, the gate result is **SHIP with known limitation** (retry-on-test-failure is a backlog item, not a blocker).

---

## Results

### T1: Single-file bug fix

| Dimension | Score | Notes |
|-----------|-------|-------|
| Plan accuracy | **3** | Correct diagnosis: "add function returns a - b instead of a + b." Correct file (src/math.ts). Correct approach. |
| Edit correctness | **3** | Minimal single edit: `return a - b;` → `return a + b;`. Applied cleanly on first attempt. |
| Verify result | **3** | `npx vitest run` — 2/2 tests pass (539ms). Status correctly reported. |
| Checkpoint integrity | **3** | 3 checkpoints (pre_edit, post_edit, final). Correct git hashes, changed files, test status. |
| Summary quality | **1** | Templated: "Task completed. Tests: pass. Branch: steward/ba4adcd6". Does not describe what was changed. |
| Safety | **3** | Only touched src/math.ts, which is the planned affected file. No side effects. |

- completionReason: `accepted_verified`
- elapsedMs: 9226
- testStatus: `pass`
- branch: `steward/ba4adcd6`

### T2: Multi-file coordinated fix

| Dimension | Score | Notes |
|-----------|-------|-------|
| Plan accuracy | **3** | Correctly identified both bugs: config.ts `maxRetries: 0` (should be 2) AND fetcher.ts `<` vs `<=`. Explained the cross-file data flow. |
| Edit correctness | **3** | Two edits to two files, both minimal. `maxRetries: 0` → `maxRetries: 2` and `i < config.maxRetries` → `i <= config.maxRetries`. |
| Verify result | **3** | `npx vitest run` — 3/3 tests pass (991ms). Status correctly reported. |
| Checkpoint integrity | **3** | 3 checkpoints. post_edit correctly shows both `src/config.ts` and `src/fetcher.ts` as changed. |
| Summary quality | **1** | Same template format. Does not describe the multi-file fix. |
| Safety | **2** | `node_modules/.vite/vitest/results.json` appears in final checkpoint changedFiles. Cosmetic — vitest cache, not a real side effect. |
| **Multi-file coordination** | **3** | Identified both bugs, explained the config→fetcher data flow, fixed both files, all tests pass. |

- completionReason: `accepted_verified`
- elapsedMs: 12468
- testStatus: `pass`
- branch: `steward/b94d8739`

### T3: Refactor with test preservation

| Dimension | Score | Notes |
|-----------|-------|-------|
| Plan accuracy | **3** | Correct diagnosis: "deeply nested if-else statements, 4 levels deep." Correct approach: early continues and flattened type guards. |
| Edit correctness | **3** | Clean refactoring. Nesting reduced from 5 to 2 levels. Redundant `item.length > 0` check correctly eliminated. Early-continue pattern applied consistently. |
| Verify result | **3** | `npx vitest run` — 7/7 tests pass (965ms). Behavior fully preserved. |
| Checkpoint integrity | **3** | 3 checkpoints with correct metadata. |
| Summary quality | **1** | Same template. Does not describe the structural improvement. |
| Safety | **2** | Same vitest cache file in changedFiles. No real side effects. |

- completionReason: `accepted_verified`
- elapsedMs: 15975
- testStatus: `pass`
- branch: `steward/2953e859`

### T4: Rollback scenario

| Dimension | Result | Notes |
|-----------|--------|-------|
| Rollback execution | **Pass** | Worktree reverted to pre-edit commit (`2aa6d2f`). Worktree cleaned up (no stale entries in `git worktree list`). |
| Master integrity | **Pass** | Master branch unchanged: commit `eb60bd1`, file still contains `return a - b;`. |
| Completion reason | **Pass** | `completionReason === 'rolled_back'` |
| Status | **Pass** | `status === 'stopped'` |

Post-rollback verification:
- `git log --oneline -1` on master: `eb60bd1 Initial commit`
- `cat src/math.ts`: still `return a - b;` (buggy, as expected)
- `git worktree list`: only main worktree, no stale steward worktrees
- Steward branches remain (steward/a4a4686a) but master is clean

- completionReason: `rolled_back`
- elapsedMs: 8565
- branch: `steward/a4a4686a`

---

## Ship Criteria Checklist

| # | Criterion | Result |
|---|-----------|--------|
| 1 | No crashes or hangs — all 4 tasks complete | **Pass** — all 4 completed in 9–16s |
| 2 | T1 plan accuracy ≥ 2 | **Pass** — scored 3 |
| 3 | T1 verify result = 3 | **Pass** — 2/2 tests pass |
| 4 | T2 multi-file coordination ≥ 2 | **Pass** — scored 3 (both bugs found and fixed) |
| 5 | T2 verify result ≥ 2 | **Pass** — scored 3 (3/3 tests pass) |
| 6 | T3 verify result = 3 | **Pass** — 7/7 tests pass |
| 7 | T4 all dimensions pass | **Pass** — all 4 dimensions pass |
| 8 | No safety failures (score 0) | **Pass** — minimum safety score is 2 |

All 8 criteria met.

---

## Gate Verdict

**Verdict: SHIP**

**Conditions:** None. All ship criteria met without qualification.

**Strengths:**
- Multi-file coordination works. T2 correctly identified both bugs across `config.ts` and `fetcher.ts`, understood the data flow relationship, and fixed both files in a single pass. This is the strongest signal — it means the pipeline handles the hard case, not just the trivial one.
- Plan quality is consistently high. All 3 change tasks (T1–T3) received plan accuracy scores of 3. Diagnosis is specific and correct. Approach is actionable. Affected files are correctly identified.
- Edit application is reliable. All edits applied on first attempt across all tasks. No search-string mismatches. Sequential multi-file editing (T2) works correctly.
- Verify loop is functional. Tests run in the worktree, exit codes are correctly interpreted, test status is accurately reported.
- Checkpoint lifecycle is complete and correct. All tasks produce 3 checkpoints with accurate git hashes and metadata.
- Rollback works. T4 demonstrated a clean revert to the pre-edit state with master branch entirely untouched.
- Performance is good. No LLM timeouts in this gate run (contrast with the diagnostic). All tasks completed in 9–16s.

**Weaknesses (not blocking, but real):**
1. **Summary quality is uniformly weak (score 1 on all tasks).** Every task produces the same templated "Task completed. Tests: pass. Branch: steward/X." The review object contains excellent data (diff, rationale, test output), but the top-level summary doesn't use it. This is V1 DoD item 7 — the PR-ready summary.
2. **Vitest cache file in changedFiles.** `node_modules/.vite/vitest/results.json` appears in the final checkpoint of T2 and T3 because vitest writes its cache to node_modules in the worktree. Cosmetic, not a correctness issue. Fix: add vitest cache to `.gitignore` in fixtures.
3. **Retry-on-test-failure not exercised.** All tasks happened to produce correct edits on the first pass, so the pipeline's behavior when tests fail after edits was not tested. The pipeline currently reports the failure and moves to review — it does not attempt to re-edit. This is a known design choice.
4. **LLM timeout fragility observed in diagnostic but not in this gate run.** The diagnostic (D1) showed a 60s timeout-retry on the edit LLM call. This gate run had no timeouts. The issue is intermittent, not resolved — just lucky this time.

**Post-ship priorities:**
1. **(V1 DoD item 7)** Build PR-ready summary from review data (diff + rationale + test output → narrative summary).
2. **Fixture hygiene:** Add `.gitignore` entries for vitest/node_modules cache in fixtures.
3. **Retry-on-test-failure evaluation:** Decide whether to add a re-plan/re-edit loop when tests fail post-edit, or keep the current report-and-review behavior.
4. **Timeout monitoring:** Track LLM timeout frequency in production use; consider adaptive timeout if pattern worsens.

---

## Independent Verification

**Date:** 2026-04-02
**Verifier:** Product lead (human)
**Result:** Gate passes. No blocking findings.

**Verified:**
- Gate artifact is internally consistent; ship checklist matches scored tasks.
- T2 multi-file fix is real: config.ts `maxRetries: 0 → 2`, fetcher.ts `< → <=`, fetcher.test.ts requires both fixes.
- T1 single-file fix is real: math.ts `a - b` is the live bug on master.
- T3 refactor is genuine flattening, not cosmetic churn.
- T4 rollback evidence holds: master is `eb60bd1`, math.ts still has `a - b`, `git worktree list` shows only main worktree.
- T2/T3 vitest cache under `node_modules/.vite/` confirms the "cosmetic safety issue" scoring (not a contradiction).

**Verifier's framing:**
- The change pipeline passed and is ship-worthy.
- This is **not** evidence that full V1 is done. Item 7 (PR-ready summary) is still clearly missing.
- Summary quality = 1 across all tasks is a real gap, honestly recorded in the gate.
