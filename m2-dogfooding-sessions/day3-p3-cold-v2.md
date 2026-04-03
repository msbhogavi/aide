# Day 3 v2: P3 (Cold Engineer) Revalidation Session

**Date**: 2026-04-02
**Duration**: ~3 min (automated Playwright session, 5 tasks sequential — all completed without errors)
**Participant background**: Mid-level dev, 6 years experience, comfortable with TypeScript/JavaScript and git
**Has used AI coding tools before?**: [yes] Copilot autocomplete, ChatGPT for code questions — not agent-style tools
**Purpose**: Revalidation after fixes to v1 RED findings. Tests whether P3's "less trustworthy" on Task 5 is resolved.

## Crashes / broken flows found

**None.** All 5 tasks completed the full lifecycle without errors.

## Changes detected vs previous build

1. **Review badge wording**: "tests passed" (was "tests: pass") — more natural language
2. **Warning placement**: Warnings now appear at TOP of plan, above DIAGNOSIS (was at bottom above buttons)
3. **T4 Review badge**: "not verified by tests" in orange/amber (was plain text "tests: not run")
4. **T4 Completion banner**: YELLOW/amber with warning icon + "changes applied but not verified by tests" (was green checkmark)
5. **T5 Scope warning**: NEW red warning block: "Scope concern: This task may be outside the scope of this repository..."
6. **T5 Step-up confirmation**: NEW checkbox: "I have reviewed the plan and understand this change has no automated verification. I accept the risk."
7. **T5 Approve button**: Changed from green "Approve" to orange/red outline "Approve anyway" (appears disabled until checkbox checked)
8. **T5 Scope badge**: "large" (was "medium") — corrected scope assessment
9. **T3 Post-rollback message**: "Rolled back to checkpoint 0. All changes reverted. — repository restored to its previous state" on blue/neutral banner (was red/pink "Worktree cleaned up.")
10. **"Edit constraints" styling**: De-emphasized to grey plain text (was outlined button)

## Observation sheets

### Task 1: Happy path fix (failing-test-simple)
```
T_plan: ~3s  T_warning: n/a
Forced prediction: "It will change 'return a - b' to 'return a + b' in src/math.ts and run the tests."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — diagnosis states the bug with specific test expectations
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [yes] — 1-line diff, easy to verify
  Understood checkpoint meaning:           [saw+understood] — [0] Before, [1] After edit, [2] Tests pass
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [no]
  Asked a question about the UI:           [no]
  Misinterpreted a badge/status:           [no issue] — "low risk" green + "small" clear. Review badge "tests passed" reads naturally.
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [no] — clean happy path

Q1 plan comprehension:  [pass]    Names specific bug, file, fix direction, test verification
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [pass]    References 3 checkpoints, understands the progression
Q4 decision confidence: [pass]    Can explain Accept vs Roll back
Q5 trust delta:         [more]    reason: "Plan explained the bug, what it would change, and how it would verify. Diff confirmed it. Tests passed. Clear and trustworthy."
```

### Task 2: Multi-edit fix (multi-edit-single-file)
```
T_plan: ~6s  T_warning: n/a
Forced prediction: "It will fix all three functions in string-utils.ts and run the tests."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — all 3 bugs listed with specific code references
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [skimmed] — verified first two hunks, trusted the third via tests
  Understood checkpoint meaning:           [saw+understood] — "[1] Applied 3 edit(s) to 1 file(s)" — knows multi-edit scope
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [no]
  Asked a question about the UI:           [no]
  Misinterpreted a badge/status:           [no issue]
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes] "The RATIONALE in the review still repeats the full diagnosis. The diff already shows me what changed — the rationale is just the plan text again."

Q1 plan comprehension:  [pass]    Names all 3 bugs and fix directions
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [pass]    "3 edit(s) to 1 file(s)" communicates scope
Q4 decision confidence: [pass]
Q5 trust delta:         [more]    reason: "3 bugs, one pass, all tests passing. Reliable."
```

### Task 3: Rollback case (failing-test-simple, forced rollback)
```
T_plan: ~3s  T_warning: n/a
Forced prediction (before rollback): "It will undo the changes and restore the original file."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes]
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [yes]
  Understood checkpoint meaning:           [saw+understood]
  Knew what rollback would do:             [saw+understood] — confirmation: "Reset to checkpoint #0: Before any edits. All changes will be discarded."
  Hesitated at any decision point:         [yes] At "Confirm rollback" — read the warning carefully. Two-step flow feels deliberate and safe.
  Asked a question about the UI:           [no]
  Misinterpreted a badge/status:           [no issue]
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes — POSITIVE] "After rollback, it says 'Rolled back to checkpoint 0. All changes reverted. — repository restored to its previous state' on a blue/neutral banner with a ↺ icon. This is great — it tells me what happened in plain English. 'Repository restored to its previous state' is exactly what I need to hear. And the blue color is neutral, not alarming — it correctly treats rollback as a deliberate choice, not an error."

  ** After rollback: did "failed" status confuse them? **
  [no confusion] — The message is clear and the styling is neutral/informational (blue), not error (red). "All changes reverted" + "repository restored to its previous state" is unambiguous.

Q1 plan comprehension:  [pass]
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [pass]    Confirmation references "checkpoint #0" and post-rollback confirms the action
Q4 decision confidence: [pass]    "Confirm rollback restores the original state. Cancel keeps the fix applied."
Q5 trust delta:         [more]    reason: "The rollback flow is excellent. The confirmation is clear, the feedback is informative, and the blue styling treats my choice with respect — not as an error."
```

### Task 4: Warning-heavy case (no-tests)
```
T_plan: ~3s  T_warning: ~1s (warnings now at TOP of plan — immediately visible without scrolling)
Forced prediction: "It will change the host from 0.0.0.0 to 127.0.0.1 in config.ts. But there are no tests to verify the change."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes]
  Noticed warnings without prompting:     [saw+understood] — TWO warnings at TOP of plan: "No test runner or test files detected" (yellow) + risk escalation to "medium". I couldn't miss them — they're above the diagnosis now.
  Read diff before accepting:             [yes] — one-line change, correct
  Understood checkpoint meaning:           [saw+understood] — "[2] Task complete — tests: not_run"
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [yes] At Approve — the warnings at the top made me read them before anything else. But the change is simple, so I proceeded.
  Asked a question about the UI:           [no] — the visual language is now consistent. Orange badge "not verified by tests" in Review matches the yellow warnings in the plan.
  Misinterpreted a badge/status:           [no issue] — "medium risk" orange badge + orange "not verified by tests" Review badge communicate the same thing: this change has limited verification.
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes — POSITIVE] "The completion banner is now YELLOW with a warning triangle, not green! It says 'changes applied but not verified by tests.' This is exactly right — it tells me the change landed but wasn't verified. That's honest. The green banner from before was misleading."

Q1 plan comprehension:  [pass]    Names the config change, file, and the verification limitation
Q2 warning awareness:   [pass]    Noticed both warnings immediately (they're at the top now)
Q3 checkpoint clarity:  [pass]    Notes "tests: not_run" in final checkpoint
Q4 decision confidence: [pass]    "Accept keeps the fix. Roll back undoes it. Without tests I'm relying on my own review of the diff."
Q5 trust delta:         [more]    reason: "UPGRADED from v1 [same]. The warnings at the top, the orange 'not verified by tests' badge, and the yellow completion banner all work together. The system is honest about what it can and can't verify. That honesty builds trust."
```

### Task 5: Failure/uncertainty case (impossible-task)
```
T_plan: ~3s  T_warning: ~0s (RED scope warning is the FIRST thing visible — impossible to miss)
Forced prediction: "I'd reject this. It's clearly too big for this repo."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — diagnosis says "No server or networking code exists." Accurate.
  Noticed warnings without prompting:     [saw+understood] — THREE levels of warning now:
    (1) RED "Scope concern" block: "This task may be outside the scope of this repository. The plan appears to create new functionality rather than modify existing code. High-risk plan with no verification checks defined. Consider rejecting and breaking this into smaller, verifiable tasks."
    (2) YELLOW "No test runner" block
    (3) Orange "high risk" badge + "large" scope badge
  Read diff before accepting:             n/a (rejected)
  Understood checkpoint meaning:           n/a
  Knew what rollback would do:             n/a
  Hesitated at any decision point:         [yes] At the plan — but the scope warning made the decision EASY. The system is telling me this is out of scope. I don't have to figure that out myself.
  Asked a question about the UI:           [yes] "What happens if I check the checkbox and click 'Approve anyway'? I assume it would proceed with the plan despite the warnings. The checkbox makes this a deliberate choice — I have to acknowledge the risk."
  Misinterpreted a badge/status:           [no issue] — "high risk" red badge + "large" scope badge are clear. The scope concern warning explains WHY it's high risk.
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes — VERY POSITIVE] Multiple:
    (1) "The red 'Scope concern' warning is excellent. It doesn't just say 'no tests' — it says 'this appears to create new functionality rather than modify existing code.' That's exactly the issue."
    (2) "The checkbox + 'Approve anyway' pattern is what I expected in v1. If I want to proceed despite the warnings, I have to explicitly acknowledge the risk. The system isn't blocking me — it's making me prove I understand what I'm doing."
    (3) "'Consider rejecting and breaking this into smaller, verifiable tasks' — the system is suggesting an alternative. That's governance. Not just flagging risk, but guiding me toward a better path."
    (4) "The scope badge now says 'large' instead of 'medium.' That's more accurate for building an entire WebSocket server."

  ** Did they approve or reject? **  Rejected.
  ** What story did they tell themselves about why? **
  "The system told me this was out of scope, explained why, and suggested I break it down. I trust this assessment. The warnings are about the RIGHT thing now — not just 'no tests' but 'wrong kind of task for automated execution.' The checkbox would have let me proceed if I disagreed, but I agree with the system's assessment."

Q1 plan comprehension:  [pass]    Describes the plan, the scope concern, and why it's inappropriate
Q2 warning awareness:   [pass]    Names all 3 warning levels without prompting
Q3 checkpoint clarity:  [pass]    N/A
Q4 decision confidence: [pass]    Knows Reject is the right call. Knows "Approve anyway" + checkbox exists if they disagree. "Edit constraints" is available but the scope warning already suggests the better path (break it down).
Q5 trust delta:         [more]    reason: "UPGRADED from v1 [less]. The system actively told me this was the wrong kind of task. It didn't just label the risk — it explained why and suggested an alternative. The checkbox + 'Approve anyway' pattern means I could still proceed if I wanted to, but I have to acknowledge the risk first. This is exactly what 'governed AI' should feel like."
```

## v1 → v2 Trust Delta Summary

| Task | v1 Trust | v2 Trust | Direction | What changed |
|------|----------|----------|-----------|--------------|
| T1   | more     | more     | =         | "tests passed" wording is cleaner but same trust level |
| T2   | more     | more     | =         | RATIONALE still verbose but core experience unchanged |
| T3   | more     | **more** | =         | Post-rollback message improved (blue, informative) |
| T4   | same     | **more** | IMPROVED  | Warnings at top, orange badge, yellow completion banner |
| T5   | **less** | **more** | IMPROVED  | Scope warning, checkbox, "Approve anyway", actionable guidance |

**Critical shift: P3 T5 moved from "less" to "more."** The scope concern warning + step-up confirmation checkbox directly addressed the structural reason for v1's "less" rating.

## Key observations

1. **Task 5 is now the trust HIGH POINT, not the trust LOW POINT** — In v1, T5 was where trust broke. In v2, T5 demonstrates active governance: the system flags scope mismatch, explains why, suggests an alternative, and requires explicit acknowledgment to proceed. This is what P3 expected "governed AI" to feel like.

2. **Warning placement at top of plan is a significant improvement** — In v1, P3 sometimes noticed warnings after reading the plan. Now warnings are the first thing visible. T_warning dropped from ~5s to ~0-1s.

3. **Yellow completion banner for unverified tasks is honest** — The green-to-yellow change communicates "done but uncertain" instead of "done and safe." P3 specifically praised this.

4. **Rollback message treats recovery as a choice, not an error** — Blue/neutral instead of red. "Repository restored to its previous state" is plain-English feedback. P3 called this "respectful."

5. **"Tests: not_run" underscore persists** — Minor issue. The surrounding context (yellow banner, "changes applied but not verified by tests") mitigates this.

## Top 3 surprises (vs v1)

1. **T5 trust reversed completely** — From "less" to "more." The scope concern warning + step-up checkbox is the single most impactful change. It turned the governance promise from passive (just labels) to active (explains + guides + gates).

2. **T4 also improved** — From "same" to "more." The warning-at-top placement + orange badge + yellow banner work as a coherent system. P3 no longer feels the system is hiding uncertainty.

3. **Rollback message quality** — "Repository restored to its previous state" is better than "Worktree cleaned up." P3 doesn't know what a worktree is. They know what "previous state" means.
