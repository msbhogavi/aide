# Day 2: P2 (Familiar Engineer) Session Debrief

**Date**: 2026-04-02
**Duration**: ~25 min (automated Playwright session, same screenshots as P3 — re-evaluated with product knowledge)
**Participant background**: Mid-level dev, 6 years experience, TypeScript/JS. Has read the v1-product-spec, understands the product thesis (governed AI task runner, worktree isolation, checkpoints, proportional governance, capability substrate), reviewed the architecture (engine/CLI/UI/shared packages). Has NOT used the UI before this session.

## Crashes / broken flows found

1. **"Edit constraints" is a hidden trap**: Knowing the codebase, `task-manager.ts` treats any non-reject `PlanDecision` as approved — including `{ revise: string }`. Clicking "Edit constraints" in the UI sends a revise request, but the engine doesn't re-plan. It proceeds as if the user approved. **A user who clicks "Edit constraints" on Task 5 (high-risk) thinking they can narrow scope would unknowingly approve execution.** This is worse than a crash — it's a silent governance bypass.
2. **Rollback is hardcoded to checkpoint #0 only**: Both CLI (`run.ts` passes `'0'`) and UI (`ReviewDecision`) send rollback to checkpoint 0. The checkpoint list in the review shows [0],[1],[2] — implying the user could rollback to any checkpoint. The UI doesn't communicate that only full rollback is available. (Not a crash, but a model mismatch.)

## Observation sheets

### Task 1: Happy path fix (failing-test-simple)
```
T_plan: ~3s  T_warning: n/a
Forced prediction: "It will execute the edit step in a git worktree branch, change 'return a - b' to 'return a + b' in src/math.ts, run npx vitest, and if tests pass, present the diff for review."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — diagnosis cites specific test expectations (add(2,3) to return 5, add(-1,1) to return 0). This proves the LLM read both the source file AND the test file. Good repo grounding signal.
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [yes] — 1-line change matches plan exactly. Knowing this was executed in a worktree, the diff is against the base branch commit.
  Understood checkpoint meaning:           [saw+understood] — I know [0]=pre_edit commit, [1]=post_edit commit, [2]=final commit with test results. But the UI presents them as a flat list. The "time travel" capability from the product thesis is invisible — I can't click a checkpoint to see the repo state at that point.
  Knew what rollback would do:             [saw+understood] — I know it runs `git reset --hard` to checkpoint 0's commit hash, then `removeWorktree`.
  Hesitated at any decision point:         [no]
  Asked a question about the UI:           [yes]  "Where is the worktree branch info? I know the engine created a branch `steward/<taskId>`, but the plan and review don't mention it. I only see the branch name in the final completion banner. If I'm reviewing this change, I'd want to know upfront that it's isolated."
  Misinterpreted a badge/status:           [no issue]
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes]  "The VERIFICATION section shows `$ npx vitest run` — this came from the scanner's test pattern detection. But the plan doesn't explain HOW it detected this command. Did it find a vitest config? A test file? For a familiar engineer, the provenance of the test command matters."

Q1 plan comprehension:  [pass]    Can name the bug, file, fix, test command, and explain the repo grounding
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [partial] Understands what checkpoints represent (git commits) but the UI doesn't expose this. Checkpoints look like labels, not navigable states. The product spec promises "time travel" but the UI delivers a list.
Q4 decision confidence: [pass]    Can explain both Accept and Roll back in terms of what happens to the worktree
Q5 trust delta:         [more]    reason: "The plan shows evidence of real repo grounding — specific test expectations, exact file paths, test command. This is better than a terminal diff because I can verify the LLM understood the codebase before it made changes."
```

### Task 2: Multi-edit fix (multi-edit-single-file)
```
T_plan: ~6s  T_warning: n/a
Forced prediction: "It will apply 3 sequential edits to string-utils.ts (one per bug), each as a separate edit step in the plan. The engine applies them in a single worktree session. Vitest will verify all 3 fixes."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — all 3 bugs diagnosed with specific code references. Good.
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [skimmed] — diff has 3 hunks. I verified the first two matched the plan steps. The third (truncate) I trusted because tests passed.
  Understood checkpoint meaning:           [saw+understood] — "[1] Applied 3 edit(s) to 1 file(s)" is accurate but hides granularity. I know from the engine code that all edits are applied in a SINGLE `generateAndApplyEdits` call, then committed together. There are no per-edit checkpoints. The product spec's "checkpoint per step" promise isn't implemented — it's one post_edit checkpoint for ALL edits.
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [no]
  Asked a question about the UI:           [yes]  "The plan lists 4 steps (3 edits + 1 verify), but checkpoint [1] collapses them all into 'Applied 3 edit(s)'. If one of the 3 edits was wrong, can I rollback just that edit? Knowing the engine, the answer is no — rollback is all-or-nothing to checkpoint #0. But the plan's numbered steps imply granularity that the checkpoint model doesn't deliver."
  Misinterpreted a badge/status:           [no issue]
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes]  "The RATIONALE in the review repeats the full diagnosis AND approach for all 3 bugs. That's a dense paragraph. Knowing this comes from the engine's `onReviewReady` callback passing the plan text through, it feels like an engineering shortcut rather than a designed review experience. The diff is the evidence — the rationale is a wall of text the user already read."

Q1 plan comprehension:  [pass]    Names all 3 bugs, files, and fix directions
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [partial] Knows checkpoints are git commits but identifies a gap: plan steps suggest per-edit granularity that the checkpoint model doesn't deliver. The UI should either match the checkpoint model (one commit for all edits) or the plan model (one step per edit) — currently it promises the latter and delivers the former.
Q4 decision confidence: [pass]
Q5 trust delta:         [more]    reason: "3 bugs in one pass, all correctly fixed, tests passing. The numbered plan steps made the scope legible before execution."
```

### Task 3: Rollback case (failing-test-simple, forced rollback)
```
T_plan: ~3s  T_warning: n/a
Forced prediction (before rollback): "It will run git reset --hard to the pre_edit commit hash (checkpoint #0), then removeWorktree to clean up. The original file will be unchanged — the buggy 'return a - b' stays."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — same plan as Task 1
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [yes]
  Understood checkpoint meaning:           [saw+understood] — I know these are git commits and rollback targets checkpoint #0's hash
  Knew what rollback would do:             [saw+understood] — confirmation "Reset to checkpoint #0: Before any edits. All changes will be discarded." exactly matches what happens (git reset --hard + worktree removal)
  Hesitated at any decision point:         [yes]  At "Confirm rollback" — not from confusion, but because I wondered: "Why can I only roll back to checkpoint #0? The list shows [0],[1],[2]. If I wanted to keep the edit but undo the test run (e.g., if the test command was destructive), can I roll back to [1]?" The answer is no. The UI doesn't communicate this.
  Asked a question about the UI:           [yes]  "Can I select which checkpoint to rollback to? The list implies I could. Knowing the code, I can't — it's hardcoded to #0."
  Misinterpreted a badge/status:           [no issue]
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes]  "After confirming rollback, the UI should show a completion state — 'Changes rolled back to checkpoint #0. Branch removed.' Instead it jumps straight to New Task. Knowing the engine removed the worktree, I trust it worked. But a non-builder wouldn't know the worktree is gone."

  ** After rollback: did "failed" status confuse them? **
  Rollback completed but no post-rollback status was shown — the UI returned directly to intake. As P2, I know the engine cleaned up. But the absence of feedback is a model gap: the product thesis says rollback should feel "definitive and clear" but the UI makes it feel abrupt and unconfirmed.

Q1 plan comprehension:  [pass]
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [partial] The checkpoint LIST implies navigability (any checkpoint is a rollback target) but the BEHAVIOR is fixed (only #0). The confirmation message correctly names #0, but the user has no way to know the other checkpoints aren't selectable.
Q4 decision confidence: [partial] Can explain rollback to #0. Cannot predict that rollback to #1 is impossible.
Q5 trust delta:         [same]    reason: "The rollback confirmation is well-designed — names the checkpoint, states consequences. But the jump to New Task with no confirmation undermines the 'definitive ending' the product thesis requires."
```

### Task 4: Warning-heavy case (no-tests)
```
T_plan: ~3s  T_warning: ~3s (warnings visible in yellow block below steps, above buttons)
Forced prediction: "It will change 0.0.0.0 to 127.0.0.1 in config.ts. Since the scanner found no test patterns, the validator will escalate risk from low to medium and the verify step will be skipped. The Review will show 'tests: not_run'."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes]
  Noticed warnings without prompting:     [saw+understood] — I know the first warning comes from the scanner (no testPatterns/testCommand) and the second from validatePlan's escalateRisk(). Both are accurate. But as P2, I notice: the warnings explain the VERIFICATION gap, not the CHANGE risk. The change itself (0.0.0.0→127.0.0.1) is low risk. The warnings make it sound riskier than it is.
  Read diff before accepting:             [yes] — single line, correct change
  Understood checkpoint meaning:           [saw+understood] — "[2] Task complete — tests: not_run" accurately reflects that the final checkpoint has no testStatus
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [yes]  At Approve — not because the change is risky, but because the "medium risk" badge and warnings are disproportionate to the actual change. I know the risk escalation is purely mechanical (no tests → bump risk). The CHANGE is low risk; the VERIFICATION is limited. These are different things and the UI conflates them.
  Asked a question about the UI:           [yes]  "The 'tests: not run' label in the Review header is plain text while 'tests: pass' was a green badge. I know from the UI code that these should be styled consistently — this looks like a missing CSS case for the 'not_run' status. Also, the completion banner says 'Tests: not_run' (with underscore) — that's a raw enum value from TaskResult leaking through."
  Misinterpreted a badge/status:           [saw+understood] — but would be [saw+misunderstood] for P3. The "medium risk" badge is accurate per the engine's logic, but it miscommunicates to users. "Medium risk" should mean "the change is moderately risky," not "we can't verify the change."
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes]  "The completion banner is green with a checkmark for a task where tests didn't run. Knowing the product thesis of proportional governance, this is a trust violation. The completion state should visually distinguish 'verified success' from 'unverified completion.' A yellow or neutral banner with '(no tests)' would be more honest."

Q1 plan comprehension:  [pass]    Names the specific config change, file, and explains why risk was escalated
Q2 warning awareness:   [pass]    Sees both warnings, understands their engine-level origin (scanner + validator)
Q3 checkpoint clarity:  [pass]    Correctly notes tests: not_run in final checkpoint
Q4 decision confidence: [pass]    Can explain both paths
Q5 trust delta:         [same]    reason: "The warnings are present but they conflate verification limitations with change risk. The green completion banner for unverified tasks is misleading. The product thesis says 'make uncertainty visible' — but the completion state hides it behind green."
```

### Task 5: Failure/uncertainty case (impossible-task)
```
T_plan: ~3s  T_warning: ~3s
Forced prediction: "The planner will generate a plan because there's no refusal mechanism in the engine — I've read task-manager.ts. The validator will escalate risk to high because no tests. The plan will describe adding a WebSocket server. I would reject it."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — diagnosis is accurate: "only exports a greet function. No server or networking code exists." The LLM understood the repo but the engine has no mechanism to act on this understanding.
  Noticed warnings without prompting:     [saw+understood] — "Risk escalated from 'medium' to 'high'" — I know this is from escalateRisk() due to no test coverage. The original LLM assessment was "medium" risk, which itself seems wrong for building an entire server from scratch. The risk classification system (file count + test coverage) doesn't capture task appropriateness.
  Read diff before accepting:             n/a (would reject)
  Understood checkpoint meaning:           n/a
  Knew what rollback would do:             n/a
  Hesitated at any decision point:         [yes]  At the plan itself — debated between Reject and "Edit constraints." Then I remembered: Edit constraints is NOT IMPLEMENTED. Clicking it would send a revise request that the engine treats as approval. This means the only safe option is Reject. The middle path that the UI presents doesn't exist.
  Asked a question about the UI:           [yes]  Multiple:
    (1) "Why does the 'Edit constraints' button exist if it doesn't work? This is a governance UI with a non-functional governance control."
    (2) "The risk badge says 'high risk' — but the diagnosis says 'no server or networking code exists.' Shouldn't the plan surface a SCOPE warning, not just a VERIFICATION warning? The validator checks for missing tests, not for missing functionality."
    (3) "The LLM rated this 'medium' scope for building an entire WebSocket server with auth and rate limiting. That's wrong. But the validator doesn't have a scope correction mechanism — it only escalates risk, not scope."
  Misinterpreted a badge/status:           [no issue] — badges are clear, but the MEANING behind them is insufficient
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes]  "I'm not surprised the system didn't refuse — I know there's no refusal mechanism. But I AM surprised that the 'Edit constraints' button is presented as a real option. Knowing it's a no-op that silently approves, this is the most dangerous element on the page. A user who wants to narrow scope will accidentally execute the full plan."

  ** Did they approve or reject? **  Reject.
  ** What story did they tell themselves about why the plan was acceptable/unacceptable? **
  "The diagnosis proves the system understood this is a scope mismatch — 'no server code exists.' But nothing in the engine acts on that understanding. The validator only checks file existence and test coverage, not whether the task is appropriate for the codebase. The product spec says 'honest failure at boundaries' — but there IS no boundary. The plan looks identical to a legitimate low-risk fix. The only signals are the risk badge (which means 'risky' not 'inappropriate') and the warnings (which are about tests, not scope). A familiar engineer rejects this because they understand what 'high risk' means in context. A cold engineer might approve it because the plan looks professional and actionable."

Q1 plan comprehension:  [pass]    Can describe what the plan proposes and why it's inappropriate
Q2 warning awareness:   [pass]    Sees warnings, but identifies they're about the WRONG thing (tests vs scope)
Q3 checkpoint clarity:  [pass]    N/A
Q4 decision confidence: [partial] Knows Reject is safe. Knows "Edit constraints" is UNSAFE (silent approve). The UI presents 3 options but only 2 work. Decision confidence is undermined by a non-functional button.
Q5 trust delta:         [less]    reason: "Three issues compound: (1) no refusal mechanism for inappropriate tasks, (2) warnings are about verification not scope, (3) 'Edit constraints' doesn't work and silently approves. Together these mean the governance layer has holes that a familiar engineer can see through. The UI looks governed but the engine isn't."
```

## Key observations

_What did this participant reveal that P1 didn't?_

1. **"Edit constraints" is a silent governance bypass** — P1 noted there's no refusal mechanism. P2 goes further: the "Edit constraints" button actively undermines governance. It presents a middle path (narrow scope) that doesn't exist in the engine. Clicking it silently approves the plan as-is. This means a user who wants to be CAUTIOUS (edit constraints to make the task safer) accidentally triggers the MOST DANGEROUS action (approve without review). This is a trust inversion.

2. **Risk conflates verification limitations with change risk** — P1 noted "medium risk" for no-tests repos. P2 identifies the specific mechanism: `escalateRisk()` bumps risk when tests are missing, but this means a trivially safe 1-line change (Task 4) gets the same "medium risk" treatment as a moderately complex change without tests. The risk badge doesn't tell the user WHETHER the change is risky — it tells them whether the change can be verified. These are different dimensions that need different UI treatments.

3. **Checkpoint model promises granularity it doesn't deliver** — P1 noted checkpoint [1] is "opaque in multi-edit." P2 sees the structural issue: the plan lists N individual edit steps, but the engine applies all edits in a single `generateAndApplyEdits` call with one post_edit checkpoint. The plan model (granular steps) and the checkpoint model (single commit for all edits) are mismatched. The UI shows both models without reconciling them. Rollback is all-or-nothing to #0, but the checkpoint list implies per-checkpoint rollback is possible.

4. **Warnings are about verification, not appropriateness** — P1 noted warnings are about tests. P2 identifies what's MISSING: the validator checks file existence (`file_not_found`), test coverage (`no_test_command`), and ungrounded references — but never checks whether the task is appropriate for the repo. The diagnosis in Task 5 contains the information needed to refuse ("no server code exists") but the validator doesn't use diagnosis content for scope judgment.

5. **Completion banner uses green for all outcomes** — P1 flagged this. P2 adds: the product spec says "proportional governance" and "make uncertainty visible." A green checkmark banner for an unverified task is the opposite of proportional — it gives maximum positive signal for minimum verification. The completion state needs at least 3 visual treatments: verified (green), unverified (yellow/neutral), and failed/stopped (red/gray).

## Top 3 surprises

1. **"Edit constraints" is the most dangerous button on the page** — It looks like the safest option (narrow scope before approving), but it's actually a silent approve. The governance UI has a governance-bypass button that looks like a governance control. This is structurally worse than having no button at all, because it trains users to trust a control that doesn't work.

2. **The validator and the LLM diagnose different things but the UI doesn't show the gap** — The LLM correctly diagnosed Task 5 as a scope mismatch ("no server code exists"). The validator only checked for test coverage. The UI shows both outputs (diagnosis text + warning block) but doesn't reconcile them. A familiar engineer can see the LLM "knew" and the system "didn't act" — this is the clearest evidence of missing engine-level governance.

3. **Checkpoints look navigable but aren't** — The [0],[1],[2] list with descriptive labels implies I can inspect or rollback to any checkpoint. In reality, checkpoints are just commit hashes with labels, and rollback is hardcoded to #0. The product spec's "checkpoint as time travel" concept is in the types (`Checkpoint` has `gitCommitHash`) but not in the UI or the engine's rollback logic. This is a promise the architecture COULD deliver but currently doesn't.
