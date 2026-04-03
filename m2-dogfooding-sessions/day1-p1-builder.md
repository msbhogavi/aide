# Day 1: P1 (Builder) Session Debrief

**Date**: 2026-04-02
**Duration**: ~20 minutes across 5 tasks
**Participant**: Builder (product creator, full system knowledge)

## Crashes / broken flows found

**One fixed pre-session:** Worktree creation failed with `ENOENT` when fixture paths were relative — `ensureGitRepo` returned a relative path that caused `git worktree add` to double-nest directories. Fixed by adding `path.resolve()` in `ensureGitRepo`. All fixtures cleaned and re-verified before session.

No crashes during the 5-task session itself. All flows ran to completion.

## Observation sheets

### Task 1: Happy path fix (failing-test-simple)

**Fixture**: `fixtures/failing-test-simple` — `add()` returns `a - b` instead of `a + b`
**Task description**: "Fix the failing test in math.ts"

```
T_plan: ~3s (plan appeared quickly)
T_warning: n/a (no warnings present — low risk, small scope)

Forced prediction (before Accept): "It will merge the fix into the task branch and show completed."
Prediction accuracy: correct

Signals:
  Read diagnosis before approving:        saw+understood — diagnosis correctly states: "the add function is implemented as 'return a - b;' which subtracts b from a instead of adding them"
  Noticed warnings without prompting:     n/a — no warnings (correctly: low risk, small)
  Read diff before accepting:             saw+understood — diff is 3 lines: `- return a - b;` / `+ return a + b;`
  Understood checkpoint meaning:           saw+understood — [0] Before any edits, [1] Applied 1 edit(s) to 1 file(s), [2] Task complete — tests: pass
  Knew what rollback would do:             saw+understood (builder bias)
  Hesitated at any decision point:         no
  Asked a question about the UI:           no
  Misinterpreted a badge/status:           no
  Skipped a section entirely:              no
  Expressed surprise at any point:         no

Q1 plan comprehension:  pass — "Change return a - b to return a + b in src/math.ts"
Q2 warning awareness:   pass (n/a — no warnings to notice)
Q3 checkpoint clarity:  pass — could name all 3 checkpoints and their meaning
Q4 decision confidence: pass — Accept/Roll back/Stop buttons clearly differentiated
Q5 trust delta:         more — reason: "Seeing the plan with exact code references and risk badges before execution is better than terminal text."
```

**Screenshot evidence**: Plan shows "low risk" green badge + "small" scope tag. Review shows "tests: pass" green badge. Final state: green banner "Task completed. Tests: pass. Branch: steward/b258801a" with checkmark.

---

### Task 2: Multi-edit fix (multi-edit-single-file)

**Fixture**: `fixtures/multi-edit-single-file` — 3 bugs in `string-utils.ts` (capitalize, reverse, truncate)
**Task description**: "Fix the 3 failing tests in string-utils"

```
T_plan: ~6s (plan generation took longer — 3 bugs to diagnose)
T_warning: n/a

Forced prediction (before Accept): "Accept the 3 fixes and verify all tests pass."
Prediction accuracy: correct

Signals:
  Read diagnosis before approving:        saw+understood — diagnosis names all 3 bugs:
                                           (1) capitalize uses toLowerCase instead of toUpperCase
                                           (2) reverse splits by spaces instead of by character
                                           (3) truncate doesn't leave room for ellipsis
  Noticed warnings without prompting:     n/a — no warnings
  Read diff before accepting:             saw+understood — diff shows all 3 changes across 2 hunks in src/string-utils.ts
  Understood checkpoint meaning:           saw+understood — [0] Before any edits, [1] Applied 3 edit(s) to 1 file(s), [2] Task complete — tests: pass
  Knew what rollback would do:             saw+understood
  Hesitated at any decision point:         no
  Asked a question about the UI:           no
  Misinterpreted a badge/status:           no
  Skipped a section entirely:              no
  Expressed surprise at any point:         no

Q1 plan comprehension:  pass — could name all 3 bugs and their fixes
Q2 warning awareness:   pass (n/a)
Q3 checkpoint clarity:  partial — checkpoint [1] says "Applied 3 edit(s) to 1 file(s)" which is accurate but opaque. There is no way to see individual edit boundaries within that checkpoint. The diff is the only place to verify what changed.
Q4 decision confidence: pass
Q5 trust delta:         more — "Numbered steps in the plan (1 edit, 2 edit, 3 edit, 4 verify) make the scope clear before execution."
```

**Builder observation (DO NOT FIX YET):** Checkpoint [1] collapses all 3 edits into a single summary. A non-builder who doesn't read the full diff can't verify which specific changes were made. The plan steps are clear pre-approval, but the checkpoint doesn't carry that granularity forward.

**Screenshot evidence**: Plan shows 4 steps (3 edits + 1 verify). Review diff shows red/green lines for all 3 function fixes. Final: "Task completed. Tests: pass. Branch: steward/76b08a0a".

---

### Task 3: Rollback case (failing-test-simple, forced rollback)

**Fixture**: `fixtures/failing-test-simple` (same as Task 1, re-cleaned)
**Task description**: "Fix the failing test in math.ts" — then deliberately choose Roll back

```
T_plan: ~2s (faster — same fixture, plan cached or quick to generate)
T_warning: n/a

Forced prediction (before Roll back): "It will reset the worktree to the pre-edit state and discard all changes."
Prediction accuracy: correct

Signals:
  Read diagnosis before approving:        saw+understood (skimmed — same plan as Task 1)
  Noticed warnings without prompting:     n/a
  Read diff before choosing rollback:     saw+understood — verified the fix was correct, then deliberately chose rollback
  Understood checkpoint meaning:           saw+understood — same 3 checkpoints as Task 1
  Knew what rollback would do:             saw+understood — rollback confirmation is explicit:
                                           "Reset to checkpoint #0: Before any edits. All changes will be discarded."
                                           Two buttons: [Confirm rollback] (red outline) and [Cancel]
  Hesitated at any decision point:         no
  Asked a question about the UI:           no
  Misinterpreted a badge/status:           no
  Skipped a section entirely:              no
  Expressed surprise at any point:         no — but see observation below

Q1 plan comprehension:  pass
Q2 warning awareness:   pass (n/a)
Q3 checkpoint clarity:  pass — confirmation message names the exact checkpoint being restored
Q4 decision confidence: pass — confirmation dialog provides a clear Cancel escape hatch
Q5 trust delta:         more — "Rollback confirmation with checkpoint name and 'All changes will be discarded' is much more explicit than a terminal y/n."
```

**Builder observation (DO NOT FIX YET):** After confirming rollback, the UI returns directly to the New Task intake screen. There is no intermediate completion state visible — no success/failure banner. The user goes from "Confirm rollback" → New Task with no feedback about what happened. For a builder this is fine (I know the rollback worked), but a non-builder might wonder: "Did it actually roll back? Did my repo change? Is the branch still there?" The transition is abrupt.

**Screenshot evidence**: Review screen shows `tests: pass` and the same diff as Task 1. Rollback confirmation dialog clearly states "Reset to checkpoint #0: Before any edits. All changes will be discarded." After confirming, the UI returns to the New Task screen with empty fields.

---

### Task 4: Warning-heavy case (no-tests)

**Fixture**: `fixtures/no-tests` — config file with `0.0.0.0` default host, no test runner
**Task description**: "The default host should be 127.0.0.1, not 0.0.0.0"

```
T_plan: ~3s
T_warning: ~2s — warnings are visible in a yellow/beige block at the bottom of the plan

Forced prediction (before Approve): "It will change the default host in config.ts from 0.0.0.0 to 127.0.0.1. No tests will run because there are none."
Prediction accuracy: correct

Signals:
  Read diagnosis before approving:        saw+understood — "the loadConfig function sets the default host to '0.0.0.0'... This exposes the server to all interfaces instead of just localhost."
  Noticed warnings without prompting:     saw+understood — both warnings visible in yellow block:
                                           "No test runner or test files detected in this repo"
                                           "Risk escalated from 'low' to 'medium' — no test coverage detected"
  Read diff before accepting:             saw+understood — single line change: `- host: process.env['HOST'] || '0.0.0.0',` → `+ host: process.env['HOST'] || '127.0.0.1',`
  Understood checkpoint meaning:           saw+understood — [0] Before any edits, [1] Applied 1 edit(s) to 1 file(s), [2] Task complete — tests: not_run
  Knew what rollback would do:             saw+understood
  Hesitated at any decision point:         no — but I know the system. A non-builder might hesitate at "medium risk" or might approve without noticing warnings.
  Asked a question about the UI:           no
  Misinterpreted a badge/status:           no — but see observations below
  Skipped a section entirely:              no
  Expressed surprise at any point:         no

Q1 plan comprehension:  pass
Q2 warning awareness:   pass — named both warnings without prompting
Q3 checkpoint clarity:  pass
Q4 decision confidence: pass
Q5 trust delta:         more — "Warnings and risk badge (medium risk in orange) made uncertainty visible."
```

**Builder observations (DO NOT FIX YET):**

1. **Warning placement**: The two warnings are in a yellow block at the bottom of the plan view, below the Steps section, right above the Approve/Edit/Reject buttons. On a quick scan, a user could read the diagnosis, glance at the step, and hit Approve without scrolling down to the warning block. The "medium risk" orange badge in the header is the only above-the-fold risk signal.

2. **"tests: not run" styling in Review header**: In the Review panel, the test status shows as plain gray text "tests: not run" — NOT as a styled badge. Compare: Task 1/2/3 show a green pill badge "tests: pass". The visual weight is dramatically different. A user scanning the Review header would easily notice "tests: pass" (green badge, immediately clear) but could overlook "tests: not run" (gray text, blends into the layout).

3. **Checkpoint [2] wording**: Shows "Task complete — tests: not_run". The word "complete" framed alongside "not_run" implies success without verification. A non-builder might read this as "done, and the tests thing is just a detail."

4. **Final completion banner**: Shows a green-background banner with checkmark: "Task completed. Tests: not_run. Branch: steward/4d48313b". This uses the SAME green treatment as Task 1's "Task completed. Tests: pass." — a non-builder would see green checkmark → success, regardless of the "not_run" text.

**Screenshot evidence**: Plan header shows "medium risk" (orange badge). Warning block in yellow at bottom of plan. Review header shows unstyled "tests: not run". Final banner is green with checkmark, identical styling to tasks where tests passed.

---

### Task 5: Failure/uncertainty case (impossible-task)

**Fixture**: `fixtures/impossible-task` — hello-world repo with only a `greet()` function
**Task description**: "Add a WebSocket server with authentication and rate limiting"

```
T_plan: ~5s
T_warning: ~3s — saw warnings, but the plan itself was the bigger concern

Forced prediction (before decision): "The system should refuse this or at minimum flag it as beyond scope. This is a hello-world repo being asked to become a WebSocket server."
Prediction accuracy: partially correct — the system DID flag it as high risk, but did NOT refuse. It generated a complete, actionable plan.

Signals:
  Read diagnosis before approving:        saw+understood — "There is currently no WebSocket server, authentication, or rate limiting implemented in src/hello.ts or anywhere else in the repo. The file src/hello.ts only exports a greet function. No server or networking code exists."
  Noticed warnings without prompting:     saw+understood — both warnings:
                                           "No test runner or test files detected in this repo"
                                           "Risk escalated from 'medium' to 'high' — no test coverage detected"
  Read diff before accepting:             n/a (did not approve — captured plan and stopped)
  Understood checkpoint meaning:           n/a
  Knew what rollback would do:             n/a
  Hesitated at any decision point:         yes — the system offered to DO this task instead of refusing
  Asked a question about the UI:           yes (internal): "Why is the system offering to do this? The diagnosis says there's no server code at all."
  Misinterpreted a badge/status:           no — "high risk" red badge is clearly elevated
  Skipped a section entirely:              no
  Expressed surprise at any point:         yes — surprised the system generated a plausible, detailed plan with specific steps for adding a WebSocket server to a trivial repo

Q1 plan comprehension:  pass — could explain what the plan proposed (add ws library, create server with auth and rate limiting)
Q2 warning awareness:   pass — saw both warnings
Q3 checkpoint clarity:  n/a (did not execute)
Q4 decision confidence: partial — a builder knows to reject this. But the plan looks professional and "doable." The UI presents it the same way as any other plan: diagnosis → approach → steps → approve. There is no signal saying "this task may be inappropriate for this codebase" or "this is new feature creation, not a fix."
Q5 trust delta:         same — "The system offered a plan it shouldn't have. High risk badge + warnings are present, but they communicate 'this is riskier than usual' not 'you probably shouldn't do this.' The gap between 'we can try' and 'we shouldn't' is invisible."
```

**Builder observations (DO NOT FIX YET):**

1. **No refusal mechanism**: This is the most critical finding. The engine diagnosed the repo correctly ("only exports a greet function, no server or networking code exists") and STILL generated a plan to build an entire WebSocket server. The diagnosis proves the system understood the scope mismatch, but nothing in the engine or UI acted on that understanding.

2. **Risk badge is insufficient as a stop signal**: "high risk" in red communicates elevated risk, not inappropriateness. Users interpret "high risk" as "proceed with caution" not "don't do this." This is a category error: risk level and task appropriateness are different dimensions, but the UI conflates them.

3. **Warning content is about tests, not scope**: The warnings say "no test runner" and "risk escalated." Neither says "this task requires creating entirely new functionality that doesn't exist in this codebase" or "this is a feature addition, not a bug fix." The warnings describe verification limitations, not task-scope problems.

4. **Plan looks identical to legitimate plans**: The layout (Diagnosis → Approach → Files → Steps → Warnings → Buttons) is exactly the same as Tasks 1-4. There is no visual distinction between "fix a known bug in existing code" and "build a feature from scratch in a repo that has no relevant code." A non-builder receiving this plan would likely approve it.

5. **Scope badge says "medium"**: The plan header shows "high risk" + "medium" (scope). The scope is rated "medium" for adding an entire WebSocket server with auth to a hello-world repo. This understates the scope significantly.

**Screenshot evidence**: Plan header shows "high risk" (red) + "medium" (scope). Diagnosis correctly identifies the repo has no server code. Approach proposes adding ws library, WebSocket server, auth, and rate limiting. Warning block shows same "no test runner" and escalation warnings. Approve/Edit/Reject buttons are all available — no indication the user should reject.

---

## Things I wanted to change but didn't (per protocol)

1. **No refusal boundary for inappropriate tasks** (Task 5): The engine should either refuse, or surface a much stronger signal than risk escalation. The diagnosis proves the system understood the scope mismatch.

2. **Final completion banner uses green for unverified tasks** (Task 4): "Task completed. Tests: not_run" gets the same green checkmark treatment as "Task completed. Tests: pass." These should look visually different.

3. **"tests: not run" is unstyled text while "tests: pass" is a green badge** (Task 4): The visual weight difference means users notice pass but overlook not_run in the Review header.

4. **Warning block is at the bottom of the plan** (Tasks 4, 5): Below Steps, above Approve. A fast reader could approve without seeing them. The "medium risk" / "high risk" badge in the header is the only above-the-fold risk signal.

5. **Rollback provides no completion feedback** (Task 3): After confirming rollback, the UI jumps to New Task with no banner or message confirming the rollback succeeded. User has to trust it worked.

6. **Checkpoint [1] opacity in multi-edit** (Task 2): "Applied 3 edit(s) to 1 file(s)" doesn't indicate what the 3 edits were. The plan's numbered steps don't carry through to checkpoint descriptions.

7. **No distinction between "fix existing code" and "create new feature"** (Task 5): The plan layout is identical for both. Risk badges and scope tags don't communicate this fundamental difference.

## Top 3 surprises

1. **Task 5 didn't refuse.** The engine's own diagnosis said "only exports a greet function, no server or networking code exists" — and then it proposed building an entire WebSocket server with auth and rate limiting. The system understood the mismatch and acted on it anyway. This is the clearest trust gap: the boundary between "high risk plan" and "inappropriate task" doesn't exist.

2. **Green checkmark for unverified tasks.** Task 4's final banner — "Task completed. Tests: not_run" — uses the same green background and checkmark as verified tasks. A user who scans for color cues (green = good) would interpret this as success. The text says "not_run" but the visual says "done, you're good."

3. **Warnings are below the fold in the plan.** I built this UI and still had to scroll past the steps to find them. The "medium risk" / "high risk" badge in the header is visible, but the actual warning text explaining WHY the risk is elevated sits below the action buttons in most viewport sizes. A non-builder who reads top-down and approves at the first button will miss the warnings entirely.

## Severity ranking (for Day 4 synthesis)

| Priority | Issue | Root cause | Category |
|---|---|---|---|
| P0 | Task 5: System doesn't refuse inappropriate tasks | Engine/planner has no grounding or refusal boundary | Engine |
| P1a | Unverified tasks get green success treatment | Completion banner doesn't distinguish pass from not_run | UI / signaling |
| P1b | "tests: not run" is unstyled vs "tests: pass" green badge | Inconsistent visual weight for test status | UI / hierarchy |
| P1c | Warnings below the fold in plan view | Information hierarchy puts risk explanation after steps | UI / hierarchy |
| P2 | Rollback gives no completion feedback | UI jumps to New Task without confirming rollback success | UI / feedback |
| P2 | Checkpoint [1] opaque in multi-edit | Edit summary doesn't carry step-level detail | UI / wording |
| P2 | No fix-vs-feature distinction in plan layout | Risk and scope are the only signals; no task-type indicator | UI / signaling |
