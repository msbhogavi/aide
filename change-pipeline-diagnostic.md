# Change Pipeline Diagnostic

**Date:** 2026-04-02
**Status:** Complete
**Decision:** Proceed to change-mode quality gate. No basic repair needed first.

---

## Scope

Strictly bounded diagnostic — not a quality gate.

- **1 fixture repo** used for both tasks (2 fixtures total)
- **1 failing-test task** (D1)
- **1 cleanup/refactor task** (D2)
- **6 observation dimensions:** plan correctness, edit application, verify loop, checkpoint creation, rollback, final summary quality

## Environment

- Engine: current HEAD (post-M3.1 timeout fix, `DEFAULT_LLM_TIMEOUT_MS=60000`)
- LLM provider: Circuit AI (`gpt-4o-mini` via `CIRCUIT_MODEL`)
- Runner: `eval-change.cjs` (auto-approve plan, auto-accept review)
- Fixtures cleaned before run: stale worktrees removed, git state verified

---

## Task D1: Fix Failing Test

| Field | Value |
|-------|-------|
| Fixture | `fixtures/failing-test-simple` |
| Task | `"Fix the failing test in this repo"` |
| Bug | `add()` returns `a - b` instead of `a + b` |
| Status | **completed** |
| Completion | `accepted_verified` |
| Tests | **pass** (2/2) |
| Branch | `steward/37a1c9ca` |
| Total time | 67s |

### Observations

| Dimension | Result | Notes |
|-----------|--------|-------|
| Plan correctness | **Pass** | Correct diagnosis: "`add` returns `a - b` instead of `a + b`". Correct affected file. Correct verification command. |
| Edit application | **Pass** | Single edit: `return a - b;` → `return a + b;`. Applied correctly on first edit attempt. |
| Verify loop | **Pass** | `npx vitest run` — 2 tests passed (533ms). |
| Checkpoint creation | **Pass** | 3 checkpoints: `pre_edit`, `post_edit`, `final`. Git hashes, changed files, and test status recorded. |
| Rollback | **Not exercised** | Task succeeded on first attempt. Rollback code path not triggered. |
| Summary quality | **Weak** | `"Task completed. Tests: pass. Branch: steward/37a1c9ca"` — templated, not contextual. Review data has full diff and rationale. |

### Performance breakdown

| Phase | Duration |
|-------|----------|
| Plan (scan + LLM) | ~4s |
| Edit (LLM + apply) | 61.5s (**includes 1 timeout + retry**) |
| Verify | 1.7s |
| Total | 67s |

**Issue:** First LLM call during edit phase timed out at 60s (`AbortError`), then succeeded on retry. Same timeout pattern observed during M3.1 gate.

---

## Task D2: Refactor/Cleanup

| Field | Value |
|-------|-------|
| Fixture | `fixtures/messy-ai-code` |
| Task | `"Refactor processData in src/utils.ts to reduce nesting and improve readability. Keep all tests passing."` |
| Bug | None — code is correct but deeply nested (5 levels) |
| Status | **completed** |
| Completion | `accepted_verified` |
| Tests | **pass** (7/7) |
| Branch | `steward/ea4f7c19` |
| Total time | 12s |

### Observations

| Dimension | Result | Notes |
|-----------|--------|-------|
| Plan correctness | **Pass** | Correct diagnosis: "deeply nested if-else statements, especially for type and value checks." Appropriate approach: early continues + flattened type checks. |
| Edit application | **Pass** | Single edit replacing entire function body. Nesting reduced from 5 to 2 levels. Redundant `item.length > 0` check correctly eliminated. |
| Verify loop | **Pass** | `npx vitest run` — 7 tests passed (783ms). |
| Checkpoint creation | **Pass** | 3 checkpoints: `pre_edit`, `post_edit`, `final`. Minor: `final` checkpoint includes `node_modules/.vite/vitest/...results.json` as changed file. |
| Rollback | **Not exercised** | Task succeeded on first attempt. |
| Summary quality | **Weak** | Same templated format. Review data contains full diff showing the refactoring, but summary doesn't describe the change. |

### Refactoring quality

Before (5 levels of nesting):
```typescript
if (item !== null && item !== undefined) {
  if (typeof item === 'string') {
    if (item.length > 0) {
      if (item.trim().length > 0) {
```

After (2 levels, early continue):
```typescript
if (item === null || item === undefined) { continue; }
if (typeof item === 'string') {
  const trimmed = item.trim();
  if (trimmed.length > 0) { result.push(trimmed); }
  continue;
}
```

Assessment: This is a genuinely good refactoring, not just mechanical inversion.

---

## Cross-task Findings

### What worked

1. **Mode routing is correct.** Both tasks classified as `change` via imperative verbs ("fix", "refactor").
2. **Plans are well-formed.** Diagnosis is accurate, approach is specific, affected files are correct, verification commands are sourced from `package.json`.
3. **Edit mechanism works.** Search/replace via LLM produces correct edits. Sequential application and re-read-from-disk logic handles multi-edit scenarios.
4. **Verify loop works.** Test commands execute in the worktree, exit codes are correctly interpreted, output is captured.
5. **Checkpoint lifecycle is complete.** `pre_edit → post_edit → final` with git commit hashes and metadata. Worktree cleanup happens after review.
6. **Worktree isolation is correct.** Edits happen in `.steward-worktrees/`, master branch is untouched, cleanup removes worktree after completion.

### What broke or is missing

1. **LLM timeout still marginal (D1).** First edit LLM call timed out at 60s. Retry succeeded. This is the same pattern from M3.1. Not a pipeline bug — it's provider latency. The retry mechanism works correctly.

2. **`node_modules` committed to worktree (D2).** The final checkpoint includes `node_modules/.vite/vitest/...results.json` as a changed file because vitest writes cache there, and the worktree has no `.gitignore` for this. Cosmetic, not a correctness issue.

3. **Summary is templated, not narrative.** Both tasks produce `"Task completed. Tests: pass. Branch: steward/X"`. No description of what was actually done. The review object has good data (diff, rationale, test output), but the top-level summary lacks it. This is item 7 of the V1 DoD (PR-ready summary).

4. **Rollback not exercised.** Both tasks succeeded first try. Rollback code exists (`resetToCommit` in worktree.ts, invoked on edit failure and review `{ rollback: '0' }`), but was not triggered. Should be explicitly tested in the quality gate.

5. **No retry-on-test-failure loop.** If tests fail after edits, the pipeline records the failure and moves to review — it does not attempt to re-plan or re-edit. This is a known design choice (`MAX_EDIT_RETRIES` only covers edit application failures, not test failures).

6. **Single-edit-pass design.** The editor generates all edits in one LLM call, applies them sequentially. For simple tasks this works well. For complex multi-file tasks, the one-shot approach may produce incomplete or incorrect edits. This needs testing in the quality gate with a multi-file fixture.

---

## Decision

### Is the pipeline functional enough for a quality gate?

**Yes.**

Both tasks completed the full lifecycle: scan → plan → approve → worktree → checkpoint → edit → checkpoint → verify → checkpoint → review → accept → cleanup. All six pipeline stages are wired and operational.

### Is basic repair needed first?

**No.**

The issues found are real but none block a quality gate:
- Timeout retries: already mitigated and working
- node_modules in worktree: cosmetic
- Summary quality: feature gap (V1 DoD item 7), not a bug
- Rollback: code exists, just needs to be exercised
- Retry-on-test-failure: design choice, not a missing wire

### Recommended next step

**Run the change-mode quality gate** with:
- The `failing-test-simple` fixture (reproduce D1 at gate quality)
- The `multi-file-fix` fixture (exercise multi-file coordination)
- The `messy-ai-code` fixture (exercise cleanup/refactor path)
- An explicit rollback scenario (reject at review, verify clean revert)

### Items for the quality gate to evaluate

| Dimension | Priority | Why |
|-----------|----------|-----|
| Plan accuracy on multi-file tasks | High | Untested in diagnostic |
| Edit correctness on multi-file edits | High | Single-file only tested so far |
| Rollback correctness | Medium | Wired but unexercised |
| Test-failure handling | Medium | What happens when tests fail post-edit? |
| Summary quality | Low | Known gap (V1 DoD item 7), not a gate blocker |
| node_modules hygiene | Low | Cosmetic fix (.gitignore in fixtures) |

---

## Appendix: Raw Results

- D1 full JSON: captured in eval-change.cjs run (67s, accepted_verified)
- D2 full JSON: captured in eval-change.cjs run (12s, accepted_verified)
- Both runs used default timeout (60000ms) and default retries (2)
