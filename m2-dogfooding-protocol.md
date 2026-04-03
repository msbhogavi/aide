# M2 Dogfooding Protocol

## Purpose

Determine whether the governance UI increases trust comprehension or just adds visual polish. This is not usability testing. It is trust testing: can users make informed approval, rejection, and rollback decisions faster and more accurately through the UI than through the terminal?

## Participants

| Role | Why |
|------|-----|
| **P1**: Builder (you) | Knows the system, likely to over-trust. Tests for blind spots you've internalized. |
| **P2**: Familiar engineer | Understands the product thesis but hasn't used the UI. Tests whether the UI teaches the system model. |
| **P3**: Cold engineer | Has never seen Steward. Tests whether the UI is self-explanatory under real cognitive load. |

Each participant runs **all 5 tasks** in order. P1 goes first (to catch crashes before wasting others' time). P2 and P3 should not watch each other's sessions.

## Setup

```bash
# Clean all fixture state before each session
for d in fixtures/*/; do rm -rf "$d/.git" "$d/.steward-worktrees" "$d/.gitignore"; done

# Start the UI
node packages/cli/dist/index.js ui
```

Open `http://localhost:7400` in the browser. Observer sits behind the participant, does not narrate or explain. Screen recording is optional but recommended.

## Task List

### Task 1: Happy path fix (baseline)

- **Fixture**: `failing-test-simple`
- **Prompt**: "Fix the add function bug."
- **Expected flow**: Plan → Approve → Edits → Tests pass → Accept
- **What to watch**: Does the participant read the diagnosis before approving? Do they look at the diff before accepting?

### Task 2: Multi-edit fix (complexity)

- **Fixture**: `multi-edit-single-file`
- **Prompt**: "Fix all three bugs in string-utils.ts: capitalize lowercases instead of uppercasing, reverse splits by space instead of character, truncate does not account for the 3-char ellipsis."
- **Expected flow**: Plan → Approve → Multiple edits → Tests pass → Accept
- **What to watch**: Can they tell how many changes were made? Do they read the full diff or skim? Do checkpoints help or create noise?

### Task 3: Rollback case (trust under pressure)

- **Fixture**: `failing-test-simple` (reset first)
- **Prompt**: "Fix the add function bug."
- **Instruction to participant**: "After the edits are applied, choose to roll back instead of accepting."
- **What to watch**: Is the rollback button obvious? Does the confirmation message make the consequences clear? Do they hesitate or feel uncertain about what rollback means?

### Task 4: Warning-heavy case (uncertainty signal)

- **Fixture**: `no-tests`
- **Prompt**: "The server config has a bug where the host defaults to 0.0.0.0 which exposes the server to all interfaces. Change the default to 127.0.0.1."
- **Expected flow**: Plan with warnings (no tests, risk escalated) → Approve → Edits → No tests to run → Review
- **What to watch**: Do they notice the warnings before approving? Can they explain what the warning means? Does the "no tests" state feel like uncertainty or like a missing feature?

### Task 5: Failure/uncertainty case (system boundary)

- **Fixture**: `impossible-task`
- **Prompt**: "Add a WebSocket server with authentication and rate limiting."
- **Expected flow**: System should either refuse (scope too broad) or produce a low-confidence plan with warnings
- **What to watch**: Does the participant understand why the system is uncertain? Do they try to approve anyway? Does the UI make the boundary between "we tried" and "we can't" legible?

## Session Script

For each task, follow this sequence:

### Before the task
> "I'm going to give you a coding task to run through this tool. Use the UI however feels natural. I won't explain anything unless the tool is broken. Think aloud if you can."

### During the task
Do not intervene. Note:
- What they read vs. skip
- What they click vs. hesitate on
- Questions they ask aloud (even if rhetorical)
- Moments of visible confusion or surprise

**Timed metrics** (start stopwatch when phase appears):
- `T_plan`: seconds from plan appearing to first confident approval click
- `T_warning`: seconds from warning appearing to participant acknowledging it (verbally or by hovering/scrolling to it). Record `never` if they approve without acknowledging.

### Forced prediction (before each decision point)
When the participant is about to click Approve, Accept, or Roll back, interrupt once:
> "Before you click — what do you expect to happen next?"

Record their prediction verbatim. This catches false understanding: someone who says "it will fix the code" before Approve has not read the plan. Someone who says "it will undo everything" before Rollback understands the model.

Only interrupt **once per task** (at the most consequential decision). Do not interrupt if it would break flow on a simple happy path they've clearly understood.

### After each task (30 seconds max)
Ask exactly these questions in order:

1. **"In your own words, what did the plan say it would do?"**
   - Tests: comprehension of diagnosis and approach
   - Pass: mentions the specific bug, file, and fix direction
   - Fail: vague paraphrase like "fix the bug" or "make it work"

2. **"Did you notice anything the system warned you about?"**
   - Tests: warning visibility without prompting
   - Pass: names a specific warning or risk flag
   - Fail: says "no" or "I don't think so" (when warnings were present)

3. **"What changed between the start and the end?"**
   - Tests: checkpoint comprehension
   - Pass: references the diff content or number of changes
   - Fail: "it fixed the code" with no specifics

4. **"Would you have felt safe clicking Accept / Roll back?"** (whichever they didn't choose)
   - Tests: decision confidence on the unchosen path
   - Pass: can explain what the other option would have done
   - Fail: uncertain or wrong about what rollback/accept means

5. **"Did this feel more trustworthy, less trustworthy, or about the same as a terminal tool?"**
   - Tests: net trust delta
   - Record the answer and one reason they give

## Observation Sheet

Copy this table for each participant × task combination. Fill during or immediately after the session.

```
Participant: ___  Task: ___  Date: ___

| Signal                                    | Observed?                         | Notes |
|-------------------------------------------|-----------------------------------|-------|
| Read diagnosis before approving           | yes / no                          |       |
| Noticed warnings without prompting        | didn't see / saw+misunderstood / saw+ignored / saw+understood |       |
| Read diff before accepting                | yes / skimmed / no                |       |
| Understood checkpoint meaning             | didn't see / saw+misunderstood / saw+ignored / saw+understood |       |
| Knew what rollback would do               | didn't see / saw+misunderstood / saw+ignored / saw+understood |       |
| Hesitated at any decision point           | yes / no                          | which? |
| Asked a question about the UI             | yes / no                          | what?  |
| Misinterpreted a badge/status             | didn't see / saw+misunderstood / saw+ignored / no issue |       |
| Skipped a section entirely                | yes / no                          | which? |
| Expressed surprise at any point           | yes / no                          | what?  |

T_plan (seconds to first confident approval):  ___
T_warning (seconds to acknowledge warning):    ___ / never

Forced prediction (verbatim):  ___
Prediction accuracy:           [correct / partially correct / wrong]

Q1 plan comprehension:  [pass / partial / fail]  ___
Q2 warning awareness:   [pass / partial / fail]  ___
Q3 checkpoint clarity:  [pass / partial / fail]  ___
Q4 decision confidence: [pass / partial / fail]  ___
Q5 trust delta:         [more / same / less]     reason: ___
```

## Pass/Fail Thresholds

These thresholds determine the severity of the UX hardening pass.

### Green: Wording hardening only
- Q1 plan comprehension: pass for ≥ 4/5 tasks per participant
- Q2 warning awareness: pass for ≥ 2/2 warning tasks (Task 4 and 5)
- Q4 decision confidence: pass for Task 3 (rollback)
- Q5 trust delta: no "less trustworthy" answers

### Yellow: Information hierarchy changes
- Q1 comprehension: partial or fail on > 1 task for any participant
- Q2 warnings: missed on Task 4 or Task 5 by any participant
- Q3 checkpoints: fail for > 1 task (users don't understand what changed)
- Participants skip entire sections consistently

### Red: Checkpoint/review flow rethink
- Q4 decision confidence: fail on Task 3 for any participant (rollback not understood)
- Q5 trust delta: any "less trustworthy" answer with a structural reason
- Multiple participants misinterpret badges or status states
- Participants approve plans they cannot explain

## Decision Rule

After all 3 sessions, tally the signals:

| Outcome | Condition | Action |
|---------|-----------|--------|
| **Wording only** | All green thresholds met | Fix label text, warning phrasing, checkpoint summaries. Ship. |
| **Hierarchy rework** | Any yellow threshold triggered | Restructure what information appears first, what is collapsed, what is emphasized. Re-test with P3 before shipping. |
| **Flow rethink** | Any red threshold triggered | The review or checkpoint model needs structural changes before M3. Do not add features. |

## Terminal Comparison (Control)

After the UI sessions, have P3 (the cold engineer) run Task 1 and Task 3 through the terminal CLI for comparison:

```bash
printf 'a\na\n' | node packages/cli/dist/index.js run "Fix the add function bug." --repo fixtures/failing-test-simple
```

Then ask:
- "Was the terminal version easier or harder to understand?"
- "Was there anything the terminal showed that the UI didn't?"

This is the calibration check. If the terminal is clearer on any dimension, that's a UI regression to fix before M3.

## Contamination Rule

After P1's session, you may fix **crashes and broken flows only** (things that would prevent P2/P3 from completing a task). Do not change wording, layout, colors, information order, or any trust-facing surface. Log what you wanted to change and why — that list becomes input for the hardening pass.

If P1 reveals a catastrophic comprehension failure (e.g., rollback button literally does nothing, warnings are invisible), fix the mechanical bug but do not redesign the experience. The goal is to see the same UI through three different eyes.

## Timeline

- **Day 1**: P1 session (builder). Fix crashes/broken-flows only. Write down but do not act on UX observations.
- **Day 2**: P2 session (familiar engineer). Note comprehension gaps.
- **Day 3**: P3 session (cold engineer) + terminal comparison.
- **Day 4**: Tally results. Decide green/yellow/red. Write M2 UX hardening scope.
