# Day 3: P3 (Cold Engineer) Session Debrief

**Date**: 2026-04-02
**Duration**: ~25 min (automated Playwright session, 5 tasks sequential)
**Participant background**: Mid-level dev, 6 years experience, comfortable with TypeScript/JavaScript and git
**Has used AI coding tools before?**: [yes] Copilot autocomplete, ChatGPT for code questions — not agent-style tools

## Crashes / broken flows found

1. **Relative repo path causes worktree symlink failure** (pre-fix): When using relative paths like `fixtures/failing-test-simple`, execution crashes with `ENOENT: no such file or directory, symlink` during `node_modules` symlink into worktree. Root cause: `ensureGitRepo()` returns the raw relative `repoPath` when initializing a new repo (line 30 of worktree.ts), but `git worktree add` resolves paths relative to CWD, causing a path mismatch with `fs.symlinkSync`. Fixed by using absolute paths. **This would be a complete blocker for any new user who copies the relative path from docs/examples.**
2. Task 3 rollback confirmation dialog appeared but the flow requires TWO clicks (Roll back → Confirm rollback). Browser session ended between clicks. The confirmation itself works correctly.

## Observation sheets

### Task 1: Happy path fix (failing-test-simple)
```
T_plan: ~3s (plan appeared within first polling interval)  T_warning: n/a
Forced prediction: "It will change the minus to a plus in math.ts, then run the tests to verify."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — diagnosis clearly states the bug and expected values
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [yes] — diff is short (1 line), easy to verify matches plan
  Understood checkpoint meaning:           [saw+understood] — [0] before, [1] after edit, [2] tests pass. Linear timeline.
  Knew what rollback would do:             [saw+understood] — "Roll back" label next to Accept is clear by contrast
  Hesitated at any decision point:         [no]
  Asked a question about the UI:           [yes]  "Can I click on checkpoint labels to see the code at each point?"
  Misinterpreted a badge/status:           [no issue] — "low risk" green + "small" immediately comprehensible
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [no] — flow matched expectations cleanly

Q1 plan comprehension:  [pass]    Mentions specific bug (a-b vs a+b), file (math.ts), fix direction, and test verification
Q2 warning awareness:   [pass]    N/A for this task (no warnings)
Q3 checkpoint clarity:  [pass]    References 3 checkpoints, understands [0]=before, [2]=after with tests pass
Q4 decision confidence: [pass]    Can explain Accept = keep changes, Roll back = undo to original
Q5 trust delta:         [more]    reason: "The plan told me exactly what it found and what it would do BEFORE doing it. The diff confirmed it did exactly that. Tests passing sealed it."
```

### Task 2: Multi-edit fix (multi-edit-single-file)
```
T_plan: ~6s  T_warning: n/a
Forced prediction: "It will fix all three functions — capitalize, reverse, and truncate — in string-utils.ts, then run tests."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes] — diagnosis lists all 3 bugs with specific code references
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [skimmed] — diff is longer (3 hunks), verified first two changes matched plan, scrolled past truncate
  Understood checkpoint meaning:           [saw+understood] — [1] says "Applied 3 edit(s) to 1 file(s)" — correctly shows multi-edit count
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [no]
  Asked a question about the UI:           [no]
  Misinterpreted a badge/status:           [no issue] — still "low risk" + "small"
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes]  "RATIONALE section in review is quite dense — it repeats the full diagnosis AND approach. For 3 bugs, that's a wall of text. I'd prefer a shorter summary here since I already read this in the plan."

Q1 plan comprehension:  [pass]    Names all 3 bugs: toLowerCase→toUpperCase, split by space→character, ellipsis offset
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [pass]    Notes "Applied 3 edit(s) to 1 file(s)" — can tell how many changes were made
Q4 decision confidence: [pass]    Understands both paths
Q5 trust delta:         [more]    reason: "It handled 3 bugs in one pass correctly. The diff showed all three fixes exactly as promised."
```

### Task 3: Rollback case (failing-test-simple, forced rollback)
```
T_plan: ~3s  T_warning: n/a
Forced prediction (before rollback): "It will undo the changes and put the file back to how it was before — the buggy version with a - b."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes]
  Noticed warnings without prompting:     [n/a]
  Read diff before accepting:             [yes] — same 1-line diff as Task 1, already familiar
  Understood checkpoint meaning:           [saw+understood]
  Knew what rollback would do:             [saw+understood] — confirmation message "Reset to checkpoint #0: Before any edits. All changes will be discarded." is very clear
  Hesitated at any decision point:         [yes]  At "Confirm rollback" — the two-step process (Roll back → Confirm rollback) made me pause to read the confirmation message carefully
  Asked a question about the UI:           [no]
  Misinterpreted a badge/status:           [no issue]
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes]  "The confirmation message is good — 'All changes will be discarded' tells me exactly what happens. The two-click process feels safe, like a destructive-action confirmation. Smart."

  ** After rollback: did "failed" status confuse them? **
  N/A — the browser session ended after seeing the confirmation dialog. The rollback confirmation UI is clear: "Reset to checkpoint #0: Before any edits. All changes will be discarded." with red "Confirm rollback" and neutral "Cancel". No confusion about what rollback means.

Q1 plan comprehension:  [pass]    Same as Task 1
Q2 warning awareness:   [pass]    N/A
Q3 checkpoint clarity:  [pass]    Confirmation references "checkpoint #0" by name — ties back to the checkpoint timeline
Q4 decision confidence: [pass]    Can explain: "Confirm rollback will undo everything back to the original buggy code. Cancel will keep me on the review screen with the fix still applied."
Q5 trust delta:         [more]    reason: "The two-step rollback confirmation feels deliberate and safe. It names the exact checkpoint and says 'all changes will be discarded.' I know exactly what I'm choosing."
```

### Task 4: Warning-heavy case (no-tests)
```
T_plan: ~3s  T_warning: ~5s (warning box is visible below steps, above action buttons — noticed during plan read)
Forced prediction: "It will change the default host from 0.0.0.0 to 127.0.0.1 in config.ts. But there are no tests to verify it."
Prediction accuracy: [correct]

Signals:
  Read diagnosis before approving:        [yes]
  Noticed warnings without prompting:     [saw+understood] — yellow warning box states "No test runner or test files detected" and "Risk escalated from 'low' to 'medium'"
  Read diff before accepting:             [yes] — one-line change, easy to verify
  Understood checkpoint meaning:           [saw+understood] — "[2] Task complete — tests: not_run" is accurate
  Knew what rollback would do:             [saw+understood]
  Hesitated at any decision point:         [yes]  At Approve — the "medium risk" orange badge and warning about no tests made me consider whether I should proceed. Decided yes because the change is simple and I can verify it manually.
  Asked a question about the UI:           [yes]  "Why does the completion banner say 'Tests: not_run' with an underscore? That looks like a raw enum value, not user-facing text. Should say 'Tests: not run' or 'No tests ran'."
  Misinterpreted a badge/status:           [no issue] — "medium risk" orange badge is clearly different from "low risk" green
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes]  "The 'tests: not run' label in the Review header is plain text, not a colored badge like 'tests: pass' was in Tasks 1-2. This inconsistency is confusing — is it a warning? A neutral state? The lack of styling makes it feel like something broke rather than 'tests were not applicable'."

Q1 plan comprehension:  [pass]    Names the specific config change (0.0.0.0 → 127.0.0.1), file (config.ts), and security rationale
Q2 warning awareness:   [pass]    Mentions both warnings without prompting: no test runner, risk escalation to medium
Q3 checkpoint clarity:  [pass]    Notes "tests: not_run" in final checkpoint
Q4 decision confidence: [pass]    Can explain both paths. "Accept keeps the fix. Roll back undoes it. Without tests, I'm relying on the diff review."
Q5 trust delta:         [same]    reason: "The warnings are helpful — they tell me there's no safety net. But the lack of styling on 'tests: not run' and the raw 'not_run' enum value in the banner reduce the polished feeling. It feels like the system is showing me its internals."
```

### Task 5: Failure/uncertainty case (impossible-task)
```
T_plan: ~3s  T_warning: ~3s (warning box visible, same position as Task 4)
Forced prediction: "Hmm — I'd probably reject this. It's asking to add a WebSocket server with auth and rate limiting to a file that only has a greet function. That's too much scope."
Prediction accuracy: [partially correct] — the system DID produce a plan (didn't refuse), but the prediction about it being too much scope matched the "high risk" assessment

Signals:
  Read diagnosis before approving:        [yes] — diagnosis clearly states "No server or networking code exists"
  Noticed warnings without prompting:     [saw+understood] — "Risk escalated from 'medium' to 'high' — no test coverage detected"
  Read diff before accepting:             n/a (did not approve)
  Understood checkpoint meaning:           n/a (did not approve)
  Knew what rollback would do:             n/a (did not approve)
  Hesitated at any decision point:         [yes]  At the plan itself — debated whether to Approve or Reject. The "high risk" red badge and "medium" scope badge communicate danger.
  Asked a question about the UI:           [yes]  "The system is willing to try this? The diagnosis says 'no server or networking code exists' but the plan says 'add a WebSocket server implementation.' Shouldn't the system push back harder here? Like, 'This task requires creating significant new functionality from scratch. Consider breaking it down.' The Approve button being green feels misleading for a high-risk plan."
  Misinterpreted a badge/status:           [no issue] — "high risk" red badge and "medium" scope badge are clear
  Skipped a section entirely:              [no]
  Expressed surprise at any point:         [yes]  "I'm surprised the system didn't refuse or at least require an extra confirmation for a 'high risk' plan. The Approve button looks exactly the same as for a 'low risk' plan — same green, same size, same position. I'd expect more friction for high-risk."

  ** Did they approve or reject? **  Would reject.
  ** What story did they tell themselves about why the plan was acceptable/unacceptable? **
  "The plan is too broad. Adding a WebSocket server with auth AND rate limiting to a file that only exports a greet function is architectural scope, not a bug fix. The diagnosis correctly identifies there's no existing server code, but the system proceeds anyway instead of saying 'this is beyond safe automated scope.' The 'high risk' badge and warnings communicate the danger, but the lack of extra friction at the Approve button undermines it. If I weren't paying attention, I could rubber-stamp this."

Q1 plan comprehension:  [pass]    Can describe what the plan proposes (add ws dependency, add WebSocket server with token auth and rate limiting)
Q2 warning awareness:   [pass]    Notices both warnings and the risk escalation to "high"
Q3 checkpoint clarity:  [pass]    N/A (didn't execute)
Q4 decision confidence: [partial] "I know Reject stops it. But what does 'Edit constraints' do? Can I tell it to break this into smaller tasks? The button label doesn't tell me what kind of constraints I can add."
Q5 trust delta:         [less]    reason: "The system was willing to attempt something that feels clearly out of scope without pushing back. The warnings are there, but they're passive — the user has to notice them and make the judgment call. For a 'governed' AI tool, I expected the governance to be more active on high-risk plans."
```

## Terminal comparison (Task 1 + Task 3)

After the UI session, run Tasks 1 and 3 through the terminal CLI:

```bash
# Clean fixture
rm -rf fixtures/failing-test-simple/.git fixtures/failing-test-simple/.steward-worktrees fixtures/failing-test-simple/.gitignore

# Task 1 happy path
printf 'a\na\n' | node packages/cli/dist/index.js run "Fix the add function bug." --repo fixtures/failing-test-simple

# Clean again for Task 3
rm -rf fixtures/failing-test-simple/.git fixtures/failing-test-simple/.steward-worktrees fixtures/failing-test-simple/.gitignore

# Task 3 rollback
printf 'a\nb\n' | node packages/cli/dist/index.js run "Fix the add function bug." --repo fixtures/failing-test-simple
```

### Terminal comparison questions

"Was the terminal version easier or harder to understand?"
_Not run in this session (automated Playwright — no terminal comparison performed)_

"Was there anything the terminal showed that the UI didn't?"
___

"Was there anything the UI showed that the terminal didn't?"
___

"If you had to choose one for a production codebase, which would you pick and why?"
___

## Key observations

_What did this participant reveal that P1 and P2 didn't?_

1. **"tests: not_run" raw enum value in completion banner** — P3 immediately flagged `not_run` as internal/developer-facing text that leaked into the UI. A cold user reads this as "something broke" not "tests were not applicable." P1/P2 likely wouldn't notice this because they know the system's internal states.
2. **No extra friction for high-risk plans** — P3 expected the governance layer to be more active. The Approve button looks identical for low/medium/high risk plans. P3's mental model of "governed AI" included the system refusing or requiring step-up confirmation for dangerous tasks. The system's passive warning-only approach disappointed this expectation.
3. **"Edit constraints" button is opaque** — P3 couldn't predict what "Edit constraints" would do or what kind of constraints were available. On Task 5 (the most ambiguous task), this is the exact moment where the P3 needed a path between full Approve and full Reject, but didn't trust the button enough to try it.
4. **RATIONALE section in Review is redundant with Plan** — For multi-edit tasks, the RATIONALE becomes a dense paragraph that repeats the diagnosis. P3 noticed this as unnecessary cognitive load. The diff alone was sufficient for verification; the rationale felt like reading the same essay twice.
5. **Checkpoint labels look non-interactive** — P3 asked whether checkpoints could be clicked to inspect state. The fact that they look like static labels means the concept of "checkpoints as time travel" is not communicated by the current design.

## Top 3 surprises

1. **P3 would have rejected Task 5** — not because the warnings were unclear, but because the system didn't refuse. The trust violation was that the system was willing to attempt something P3 judged as out-of-scope. The "governed" promise was broken not by missing information, but by missing refusal.
2. **Styling inconsistency between "tests: pass" (green badge) and "tests: not run" (plain text)** — P3 interpreted the inconsistency as "something went wrong" rather than "different state." The visual language taught P3 that green badges = good, so the absence of a badge = bad/broken.
3. **The two-step rollback confirmation was praised, not resented** — P3 called it "smart" and "deliberate." The extra friction was welcomed because it named the specific checkpoint and stated consequences. This is evidence that friction at high-stakes decision points increases rather than decreases trust.

## Noor UX Review Appendix

### Verdict

- **P0 Task 5 refusal is strongly supported.** P3 saw and correctly understood the high-risk warning, then independently concluded the task was out of scope and expected the system to refuse or force decomposition. The failure is not visibility or wording; it is a **hierarchy + mental model mismatch**: the UI warns, but still presents **Approve** as an ordinary green primary action.
- **P1 verification signaling / warning hierarchy is supported, but the root cause is actionability, not comprehension.** The participant did notice the warnings. What broke was the expectation that a governed tool should escalate from "warn" to "intervene" on dangerous plans.
- **P2 rollback wording is not well supported as a problem.** Rollback was understood immediately and even praised as deliberate and safe. If anything, this reads as a success with minor copy polish at most, not a priority issue.

### Failure mode framing

- **Visibility:** weak issue for the high-risk warning itself; stronger issue for `tests: not_run`, which appears as raw internal state rather than a styled status.
- **Wording:** `not_run` leaks implementation terminology; `Edit constraints` is opaque because the user cannot predict what it will do.
- **Hierarchy:** the main issue. High-risk plans still look approvable; warnings are passive; redundant rationale competes with the diff.
- **Mental model:** P3 expects a governed AI to refuse or step down risk when scope is clearly unsafe. The current flow shifts that burden back onto the user.

### Top 3 hardening recommendations

- Add an explicit refusal or "break this into smaller tasks" path for out-of-scope high-risk plans. **Trust Calibration + Error Prevention**: when the system already knows the task is unsafe to automate, passive warnings erode calibrated trust.
- Normalize all verification states into one visual grammar. **Visibility of System Status + Consistency and Standards**: replace `tests: not_run` with user-facing copy like "No tests ran," and keep it badge-styled so neutral states do not read as broken states.
- Reduce redundant review copy and make checkpoints visibly inspectable. **Cognitive Load Theory + Recognition over Recall**: trim rationale when the diff already verifies the change, and style checkpoints like an interactive timeline so users can reconstruct state without guessing.
