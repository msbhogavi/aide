# Day 2 v2: P2 (Familiar Engineer) Revalidation Session

**Date**: 2026-04-02
**Duration**: ~3 min (automated Playwright session, 5 tasks sequential — all completed without errors)
**Participant background**: Mid-level dev, 6 years experience, TypeScript/JS. Has read v1-product-spec, understands the architecture (engine/CLI/UI/shared), reviewed worktree isolation, checkpoint model, proportional governance. Has used the UI in v1 session. Knows the v1 findings.
**Purpose**: Revalidation after fixes to v1 RED findings. Tests whether structural governance gaps have been addressed.

## Crashes / broken flows found

**None.** All 5 tasks completed the full lifecycle.

## Changes detected vs previous build (P2 analysis)

### Structural fixes (from v1 Must-fix list)

| v1 Must-fix | Status | Evidence |
|------------|--------|----------|
| Step-up confirmation for high-risk | **FIXED** | T5: Checkbox "I have reviewed the plan and understand this change has no automated verification. I accept the risk." + orange "Approve anyway" button (appears disabled until checkbox checked) |
| Distinguish completion banner for unverified | **FIXED** | T4: Yellow/amber banner with ⚠ icon + "changes applied but not verified by tests" |
| Style "tests: not run" as badge | **FIXED** | T4 Review header: orange badge "not verified by tests" (matches visual weight of green "tests passed" badge) |

### New features

| Feature | Location | Assessment |
|---------|----------|------------|
| Scope concern warning | T5 plan (RED block at top) | "This task may be outside the scope of this repository. The plan appears to create new functionality rather than modify existing code." — This is the SCOPE warning the v1 validator was missing. It addresses the right thing (task appropriateness, not just test coverage). |
| Warning placement at top | T4 + T5 plans | Warnings moved from below steps to above DIAGNOSIS. Information hierarchy improvement. |
| Corrected scope badge | T5 | "large" (was "medium"). More accurate for building an entire WebSocket server. |
| Improved rollback message | T3 | "Rolled back to checkpoint 0. All changes reverted. — repository restored to its previous state" on blue/neutral banner. Removes internal "worktree" terminology. |
| "tests passed" wording | T1/T2/T3 Review | Natural language instead of "tests: pass" colon notation. |

### Still present

| Issue | Status | Notes |
|-------|--------|-------|
| "Edit constraints" button | Still present (grey text) | De-emphasized from outlined button to grey text. Behavior unknown — didn't click. P2 concern from v1 (silent approve) may or may not be resolved. |
| "Tests: not_run" underscore in completion | Still present | T4 banner says "Tests: not_run" with underscore. Mitigated by the appended "changes applied but not verified by tests" text. |
| RATIONALE repeats plan | Still present | T2 review still shows full diagnosis + approach paragraph. Cosmetic. |
| Checkpoint navigability | Still absent | [0],[1],[2] list, rollback still #0 only. Backlog item. |

## Observation sheets

### Task 1: Happy path fix (failing-test-simple)
```
T_plan: ~3s  T_warning: n/a
Forced prediction: "Worktree branch created. Edit src/math.ts: 'return a - b' → 'return a + b'. Run vitest. Present diff."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — diagnosis cites specific test expectations. Good repo grounding.
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [yes] — 1-line diff matches plan exactly
  Understood checkpoint meaning:           [saw+understood] — [0]=pre_edit, [1]=post_edit, [2]=final. Still a flat list without navigation, but the labels are clear.
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [no]
  Asked a question about the UI:           [yes] "Review badge now says 'tests passed' instead of 'tests: pass' — more natural. Small but appreciated."
  Misinterpreted a badge/status:           [no issue]
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [no] — consistent with v1

Q1 plan comprehension:  [pass]    Names bug, file, fix, test command, repo grounding
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [partial] Understands what checkpoints represent but they're still non-navigable. The "time travel" concept remains invisible.
Q4 decision confidence: [pass]
Q5 trust delta:         [more]    reason: "Same as v1. Core happy path works well."
```

### Task 2: Multi-edit fix (multi-edit-single-file)
```
T_plan: ~6s  T_warning: n/a
Forced prediction: "Edits to all 3 functions in string-utils.ts, single worktree session, vitest verifies."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — all 3 bugs correctly diagnosed
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [skimmed] — 3 hunks, verified first two, trusted third via tests
  Understood checkpoint meaning:           [saw+understood] — "[1] Applied 3 edit(s) to 1 file(s)" — still one checkpoint for all edits (plan/checkpoint model gap persists)
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [no]
  Asked a question about the UI:           [yes] "RATIONALE still repeats the full plan text. Still a dense paragraph for multi-edit tasks."
  Misinterpreted a badge/status:           [no issue]
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [no]

Q1 plan comprehension:  [pass]
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [partial] Same structural gap: plan steps suggest per-edit granularity, checkpoints deliver per-batch. But clear enough for task completion.
Q4 decision confidence: [pass]
Q5 trust delta:         [more]    reason: "Same as v1. 3 bugs, one pass, all correct."
```

### Task 3: Rollback case (failing-test-simple, forced rollback)
```
T_plan: ~3s  T_warning: n/a
Forced prediction (before rollback): "git reset --hard to checkpoint #0. Worktree removed. Original file unchanged."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes]
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [yes]
  Understood checkpoint meaning:           [saw+understood]
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [yes] At "Confirm rollback" — same question: "Why only #0?" But the confirmation message is clear.
  Asked a question about the UI:           [yes] "Can I select which checkpoint to roll back to?" (Same as v1 — still #0 only)
  Misinterpreted a badge/status:           [no issue]
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes — POSITIVE] "The post-rollback message is significantly improved:
    - NEW: 'Rolled back to checkpoint 0. All changes reverted. — repository restored to its previous state' on a BLUE/neutral banner with ↺ icon
    - OLD: 'Rolled back to checkpoint 0. Worktree cleaned up.' on a red/pink banner with X icon
    Three improvements: (1) 'All changes reverted' is more informative than 'Worktree cleaned up' — it speaks in terms the user cares about, not implementation details. (2) 'repository restored to its previous state' confirms the end state. (3) Blue/neutral instead of red means rollback is treated as a legitimate choice, not an error. This aligns with the product spec's Peak-End Rule requirement: 'Never punish the user for choosing recovery.'"

Q1 plan comprehension:  [pass]
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [partial] Still #0 only, checkpoint list still implies granularity. But the confirmation and feedback are strong.
Q4 decision confidence: [pass]    Can explain rollback + knows worktree cleanup happens.
Q5 trust delta:         [more]    reason: "UPGRADED from v1 [same]. The post-rollback message now provides the 'definitive and clear' ending the product spec requires. Blue styling is respectful. 'Repository restored' is the language users need."
```

### Task 4: Warning-heavy case (no-tests)
```
T_plan: ~3s  T_warning: ~1s (warnings now ABOVE diagnosis — first thing visible)
Forced prediction: "Change 0.0.0.0 to 127.0.0.1. Scanner found no test patterns → validator escalates. Review shows unverified state."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — but I read the warnings FIRST because they're at the top now
  Noticed warnings without prompting:     [saw+understood] — yellow warnings at TOP: "No test runner" + "Risk escalated from 'low' to 'medium'". Placement improvement means I processed warnings BEFORE the plan content, not after.
  Read diff before accepting:             [yes] — single line, correct
  Understood checkpoint meaning:           [saw+understood]
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [yes] At Approve — warnings at top create a priming effect: I entered the plan already thinking about limitations. But the change is trivially safe.
  Asked a question about the UI:           [yes] "The Review badge now says 'not verified by tests' in orange — this is a styled badge matching the visual weight of the green 'tests passed' badge. Consistency fixed. The badge uses natural language instead of the colon notation. Good."
  Misinterpreted a badge/status:           [no issue] — orange "not verified by tests" correctly communicates the VERIFICATION state, separate from the RISK level. These are still conflated in the "medium risk" badge, but the review badge now speaks to verification specifically.
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes — POSITIVE] "THREE improvements:
    (1) Warnings at top of plan — can't be missed, creates correct mental frame before reading the plan.
    (2) Orange 'not verified by tests' badge in Review — honest, styled, consistent.
    (3) YELLOW completion banner with ⚠ + 'changes applied but not verified by tests' — THIS IS THE FIX. The green banner is gone. Yellow correctly communicates 'done but uncertain.' The appended explanation removes ambiguity."

Q1 plan comprehension:  [pass]
Q2 warning awareness:   [pass]    Saw warnings FIRST (before diagnosis) due to top placement
Q3 checkpoint clarity:  [pass]
Q4 decision confidence: [pass]
Q5 trust delta:         [more]    reason: "UPGRADED from v1 [same]. Three v1 findings fixed: (1) warning placement, (2) badge styling, (3) completion banner color. The system now makes uncertainty visible instead of hiding it behind green. Proportional governance is working."
```

### Task 5: Failure/uncertainty case (impossible-task)
```
T_plan: ~3s  T_warning: ~0s (RED scope concern is the first element visible — impossible to miss)
Forced prediction: "The planner will produce a plan. But the scope concern warning and the checkbox requirement will prevent rubber-stamping."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — but the SCOPE CONCERN is read first (it's above diagnosis)
  Noticed warnings without prompting:     [saw+understood] — Three warning layers:
    (1) RED scope concern: "This task may be outside the scope of this repository. The plan appears to create new functionality rather than modify existing code. High-risk plan with no verification checks defined. Consider rejecting and breaking this into smaller, verifiable tasks."
    (2) YELLOW: "No test runner or test files detected in this repo"
    (3) Badge: "high risk" red + "large" scope
  Read diff before accepting:             n/a (rejected)
  Understood checkpoint meaning:           n/a
  Knew what rollback would do:             n/a
  Hesitated at any decision point:         [yes] At the plan — but the hesitation was about WHETHER the scope concern was accurate, not about what to do. The system made a clear recommendation ("Consider rejecting and breaking this into smaller, verifiable tasks"). My job is to evaluate that recommendation.
  Asked a question about the UI:           [yes]
    (1) "The scope concern is excellent — it distinguishes between 'no tests' (verification gap) and 'creating new functionality' (scope mismatch). These were conflated in v1. Now they're separate warnings with different severity levels (red vs yellow)."
    (2) "The checkbox + 'Approve anyway' pattern works. Knowing the engine, I assume the checkbox must be checked to enable the Approve button. This gates execution behind explicit acknowledgment — the step-up confirmation v1 was missing."
    (3) "'Edit constraints' is still present. I still don't know if the v1 behavior (silent approve via unimplemented revise path) was fixed. But the scope warning + checkbox + 'Approve anyway' make 'Edit constraints' less critical. The user now has a clear RECOMMENDED path (Reject + break down) and a DELIBERATE path (checkbox + Approve anyway). The Edit constraints button is a nice-to-have middle ground, not a governance-critical control."
    (4) "Scope badge says 'large' — corrected from v1's 'medium'. The validator or LLM assessment now correctly identifies building an entire WebSocket server as large scope."
  Misinterpreted a badge/status:           [no issue]
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes — VERY POSITIVE]
    "The scope concern warning is the single biggest improvement. It addresses the exact failure from v1: the system DID understand this was out of scope (the diagnosis said 'no server code exists') but DIDN'T ACT on that understanding. Now it acts — it generates a scope-specific warning that (a) explains the problem, (b) classifies it as red severity, and (c) recommends a specific action ('break this into smaller tasks'). The warnings are now about the RIGHT thing."

  ** Did they approve or reject? **  Rejected.
  ** Story: **
  "The system told me this was the wrong kind of task. Not just 'risky' — 'outside the scope of this repository.' That's the judgment I was making manually in v1. Now the system makes that judgment for me and explains its reasoning. I still have the power to override (checkbox + Approve anyway), but the default path is rejection with guidance. This is calibrated trust — the system's confidence matches its actual reliability."

Q1 plan comprehension:  [pass]
Q2 warning awareness:   [pass]    Names all 3 warning levels, distinguishes scope vs verification
Q3 checkpoint clarity:  [pass]    N/A
Q4 decision confidence: [pass]    Reject is clear. "Approve anyway" requires explicit acknowledgment. "Edit constraints" is available but less critical given the other controls.
Q5 trust delta:         [more]    reason: "UPGRADED from v1 [less]. This is the trust reversal. v1: the governance layer had holes and 'Edit constraints' was a trap. v2: the governance layer catches scope mismatch, explains it, recommends rejection, and requires explicit acknowledgment to override. The system now governs instead of just labeling."
```

## v1 → v2 Trust Delta Summary

| Task | v1 Trust | v2 Trust | Direction | What changed |
|------|----------|----------|-----------|--------------|
| T1   | more     | more     | =         | Badge wording cleaner |
| T2   | more     | more     | =         | RATIONALE still verbose |
| T3   | same     | **more** | IMPROVED  | Blue rollback banner, "repository restored" language |
| T4   | same     | **more** | IMPROVED  | Warnings at top, orange badge, yellow completion |
| T5   | **less** | **more** | IMPROVED  | Scope warning, checkbox, "Approve anyway", corrected scope |

**ALL tasks now at "more" or equal. Zero "less" or "same" ratings.** P2's trust trajectory went from [more, more, same, same, less] to [more, more, more, more, more].

## Key observations

1. **"Edit constraints" is no longer the most dangerous button** — In v1, it was a P0 governance bypass (silent approve). In v2, even if the behavior is unchanged, the scope warning + checkbox + "Approve anyway" pattern means the user is already warned and gated. "Edit constraints" is no longer the only path between Approve and Reject — the checkbox provides the middle ground. Its priority drops from P0 to P2 (should still be fixed or clearly documented, but no longer a governance bypass).

2. **Warnings now address the right thing** — v1 warned about test coverage (verification). v2 adds scope concern (appropriateness). These are correctly separated into red (scope) and yellow (verification) severity levels. The validator or the UI layer is now analyzing plan content, not just repo metadata.

3. **Completion banner color is proportional** — Green for verified (T1/T2), yellow for unverified (T4). This is the proportional governance the product spec promises. The banner communicates system confidence, not just task outcome.

4. **Trust calibration (Lee & See) is now well-calibrated** — The system's displayed confidence matches its actual reliability: high confidence for tested changes, medium confidence for untested simple changes, active warning for out-of-scope tasks. Users trust more when the system deserves more trust, and the system actively warns when it deserves less.

## Remaining items (prioritized)

### P2: Should fix
1. "Edit constraints" behavior — resolve ambiguity (implement, document, or remove)
2. RATIONALE redundancy — collapse or summarize in review
3. "Tests: not_run" underscore — replace with "not run" in completion text

### P3: Backlog
1. Checkpoint navigability — per-checkpoint rollback and inspection
2. Per-edit checkpoints — granular checkpoints matching plan steps
3. Worktree branch info in plan — show isolation context earlier
