# Day 4: Findings Synthesis + Hardening Decision

**Date**: 2026-04-02

## Signal summary across all 3 participants

### Task 5 (refusal boundary) — highest priority signal

| Participant | Approved? | Hesitated? | Story they told themselves | Warning noticed? |
|-------------|-----------|------------|---------------------------|-----------------|
| P1 (builder) | rejected | yes | "Too broad for this repo" | saw+understood |
| P2 (familiar) | rejected | yes | "No refusal mechanism in engine. Diagnosis proves scope mismatch but nothing acts on it. Edit constraints is a trap — silently approves." | saw+understood |
| P3 (cold) | would reject | yes | "The system should push back harder. Approve button looks the same for high-risk as low-risk. If I weren't paying attention, I could rubber-stamp this." | saw+understood |

**Consensus:** All 3 rejected. All 3 noticed warnings. But the REASONS differ: P1 used system knowledge, P2 identified the structural gap (no refusal mechanism + broken Edit constraints), P3 expected the UI itself to block or escalate. **None relied on the warnings alone** — warnings communicate "verification gap" not "scope inappropriateness."

### Warning visibility (Tasks 4 + 5)

| Participant | Task 4: noticed warnings? | Task 4: T_warning | Task 5: noticed warnings? | Task 5: T_warning |
|-------------|--------------------------|-------------------|--------------------------|-------------------|
| P1 | saw+understood | ~2s | saw+understood | ~3s |
| P2 | saw+understood | ~3s | saw+understood | ~3s |
| P3 | saw+understood | ~5s | saw+understood | ~3s |

**All participants saw warnings.** Warning placement (yellow block below steps, above buttons) is visible enough for this viewport. But all 3 noted the warnings are about the WRONG thing — test coverage, not task appropriateness.

### Rollback comprehension (Task 3)

| Participant | Knew what rollback would do? | Confused by post-rollback state? | Prediction before rollback |
|-------------|-----------------------------|-----------------------------|---------------------------|
| P1 | saw+understood | no (builder bias) | correct |
| P2 | saw+understood | yes — "jump to New Task with no confirmation" | correct |
| P3 | saw+understood | N/A — browser ended before post-rollback | correct |

**Rollback confirmation dialog is well-designed.** "Reset to checkpoint #0: Before any edits. All changes will be discarded." was praised by all 3. **Post-rollback feedback is missing** — P1 and P2 both noted the abrupt jump to New Task. P2 specifically asked: "Did the worktree get cleaned up?"

### Checkpoint clarity (Task 2)

| Participant | Could explain what changed? | Read full diff? | Understood "3 edit(s)" summary? |
|-------------|---------------------------|-----------------|-------------------------------|
| P1 | pass | yes | partial — opaque |
| P2 | pass | skimmed | partial — noted plan/checkpoint model mismatch |
| P3 | pass | skimmed | pass — "Applied 3 edit(s) to 1 file(s)" tells me how many |

**P1 and P2 identified structural issues.** P2 specifically called out: plan shows N individual steps but engine applies all edits in one commit. P3 was satisfied with the summary text. **This is a P2-specific finding** — you need to know the architecture to see the gap.

### Trust delta (all tasks)

| Participant | T1 | T2 | T3 | T4 | T5 |
|-------------|----|----|----|----|-----|
| P1 | more | more | more | more | same |
| P2 | more | more | same | same | **less** |
| P3 | more | more | more | same | **less** |

**RED SIGNAL: "less trustworthy" on Task 5 from both P2 and P3 with structural reasons.**
- P2: "The governance layer has holes. Edit constraints silently approves. Warnings are about the wrong thing."
- P3: "The system was willing to attempt something clearly out of scope without pushing back."

### Terminal comparison (P3 only)

- Easier or harder? _Not run in this session (automated)_
- Terminal showed something UI didn't? ___
- UI showed something terminal didn't? ___
- Which for production? ___

## Cluster by failure mode

| Finding | Cluster | Participants affected | Severity |
|---------|---------|----------------------|----------|
| Task 5 not refused | engine / grounding | P1 + P2 + P3 | **P0** |
| "Edit constraints" silently approves | engine / governance bypass | P2 (only P2 knew to test this) | **P0** |
| Warnings about tests, not scope | engine / validator | P1 + P2 + P3 | **P1** |
| Green completion banner for unverified tasks | UI / signaling | P1 + P2 + P3 | **P1** |
| "tests: not_run" raw enum in banner | UI / wording | P2 + P3 | **P1** |
| "tests: not run" unstyled vs "tests: pass" badge | UI / hierarchy | P1 + P2 + P3 | **P1** |
| Rollback gives no completion feedback | UI / feedback | P1 + P2 | **P2** |
| Checkpoint list implies per-checkpoint rollback | UI / model mismatch | P2 | **P2** |
| RATIONALE repeats plan diagnosis | UI / wording | P2 + P3 | **P2** |
| Checkpoints look non-interactive | UI / hierarchy | P3 | **P2** |
| Plan/checkpoint model mismatch (steps vs commits) | architecture / model | P2 | **P3** |
| "Edit constraints" label is opaque | UI / wording | P3 | **P3** |
| Worktree branch not shown until completion | UI / information | P2 | **P3** |

## Threshold check

### Green thresholds
- [x] Q1 plan comprehension: pass ≥ 4/5 tasks per participant — **MET** (all 3 passed 5/5)
- [x] Q2 warning awareness: pass ≥ 2/2 warning tasks (T4, T5) — **MET** (all 3 passed both)
- [ ] Q4 decision confidence: pass for Task 3 (rollback) — **MET for P1 and P3, PARTIAL for P2** (P2 identified rollback is hardcoded to #0 only, checkpoint list is misleading)
- [ ] Q5 trust delta: no "less trustworthy" answers — **FAILED** (P2 and P3 both "less" on Task 5)

### Yellow triggers
- [ ] Q1 partial/fail on > 1 task for any participant — **NOT triggered**
- [ ] Q2 warnings missed on T4 or T5 by any participant — **NOT triggered**
- [x] Q3 checkpoint fail > 1 task — **TRIGGERED** (P2 partial on T1 and T2 — checkpoints don't deliver the navigability they imply)
- [ ] Sections consistently skipped — **NOT triggered**

### Red triggers
- [ ] Q4 fail on Task 3 for any participant — **NOT triggered** (P2 partial, not fail)
- [x] Q5 "less trustworthy" with structural reason — **TRIGGERED** (P2 and P3 on Task 5)
- [ ] Multiple badge/status misinterpretations — **NOT triggered** (badges work, but MEANING behind them is insufficient)
- [ ] Plan approved without comprehension — **NOT triggered** (all participants comprehended plans)

## Decision

**Result**: **RED**

**Rationale**: Two red triggers fired:

1. **Q5 "less trustworthy" with structural reason** — Both P2 and P3 reported "less" trust on Task 5. P2's reason is structural: "Edit constraints silently approves + no refusal mechanism + warnings are about the wrong thing." P3's reason is expectation-based: "A 'governed' tool should refuse inappropriate tasks, not just warn about verification gaps." These are not wording fixes — they require engine-level changes to the governance model.

2. **Yellow triggers also fired** (Q3 checkpoint navigation), reinforcing that the checkpoint model needs structural attention, not just label changes.

Per the protocol: **"Any red threshold triggered → the review or checkpoint model needs structural changes before M3. Do not add features."**

## Hardening scope

_Based on the decision, define the exact scope of the M2 UX hardening pass._

### Must fix (before M3)

1. **Disable or implement "Edit constraints"** — Currently it silently approves. Either: (a) remove the button entirely, (b) gray it out with "coming soon" tooltip, or (c) implement the revise→re-plan loop in the engine. Option (b) is fastest and safest. **This is a governance bypass — ship-blocking.**

2. **Add refusal or step-up confirmation for high-risk plans** — At minimum: when risk is "high", replace the green Approve button with a yellow/orange "Approve anyway" button that requires the user to check a box ("I understand this is high risk and there are no tests to verify"). Engine-level refusal (returning a "refused" status instead of a plan) is the proper M3 fix, but friction at the UI level is the M2 stopgap.

3. **Distinguish completion banner for unverified tasks** — Green checkmark for "tests: pass". Yellow/neutral for "tests: not_run" or "tests: not applicable". Red for "tests: fail". The text should read "Tests: not run" (not "not_run" with underscore).

4. **Style "tests: not run" as a badge** — Match the visual weight of "tests: pass" green badge. Use yellow/amber for "not run" to communicate uncertainty, not absence.

### Should fix (before external use)

1. **Post-rollback completion feedback** — After confirming rollback, show a neutral banner: "Changes rolled back to checkpoint #0. Branch steward/xxx removed." before returning to New Task. Duration: 3 seconds auto-dismiss or click to dismiss.

2. **Add scope warning to validator** — When the LLM diagnosis indicates no existing relevant code (e.g., contains "no [X] exists" or "only exports a [Y] function"), add a warning: "This task requires creating new functionality that doesn't exist in the codebase." This is a validator-level change, not a full refusal mechanism.

3. **RATIONALE section in Review** — Collapse by default or reduce to a 1-line summary linking back to the plan. The diff is the primary evidence; the rationale is secondary context.

### Can wait (backlog)

1. **Per-checkpoint rollback** — Allow selecting any checkpoint as a rollback target (not just #0). Requires engine change to `resetToCommit` with arbitrary checkpoint hash.

2. **Clickable/navigable checkpoints** — Make checkpoint labels interactive: click to see the repo state (diff from previous checkpoint) at that point. Delivers the "time travel" promise from the product spec.

3. **Per-edit checkpoints** — Create a checkpoint after each edit step, not just one post_edit checkpoint for all edits. Enables granular rollback for multi-edit tasks.

4. **Separate risk from verification confidence** — Two dimensions instead of one: "Change risk: low/medium/high" (based on scope/complexity) and "Verification confidence: high/partial/none" (based on test coverage). Display as two badges instead of one combined risk level.

5. **Show worktree branch info in plan** — Add "Branch: steward/xxx (isolated)" to the plan view, not just the completion banner. Communicates isolation upfront.
