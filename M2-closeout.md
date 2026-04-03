# M2 Closeout: Governance UI + Trust Hardening

**Date closed**: 2026-04-02
**Decision artifact**: `m2-dogfooding-sessions/day4-findings-v2.md`
**Decision**: GREEN — all green thresholds met, zero red triggers, both participants at "more" trust across all 5 tasks.

## What M2 set out to prove

That a local web governance surface increases **trust comprehension** — not just visual polish — compared to terminal-only interaction. Specifically:

1. Users can understand a proposed plan before approving it
2. Users notice warnings and uncertainty signals without prompting
3. Users can tell what changed between checkpoints
4. Users know when rollback is safe and what it does
5. Users trust the system more than (or at least as much as) the terminal version

## What was built (M2 core)

- Four-view governance UI: Task Intake → Plan Review → Execution Progress → Review Decision
- REST + SSE bridge between engine and UI (no transport leakage into engine logic)
- Real-time step/checkpoint streaming
- Rollback flow through the UI with confirmation dialog
- Dark/light theme support
- Capability substrate (internal, narrow — not a platform)

## What the dogfooding protocol found (v1 → RED)

| Finding | Severity | Root cause |
|---------|----------|------------|
| "Edit constraints" silently approved the plan | P0 | Engine treated any non-reject decision as approval |
| No refusal boundary for out-of-scope tasks | P0 | Engine generated plans for inappropriate tasks, only escalating risk |
| Green success banner for unverified tasks | P1 | UI didn't distinguish `completed + tests: pass` from `completed + tests: not_run` |
| "tests: not run" visually invisible | P1 | Gray text on gray surface, no badge styling |
| Warnings below the fold | P1 | Warning block placed after Steps, before buttons |
| Rollback styled as failure | P2 | Red banner, X icon for user-chosen recovery |

## What was fixed (hardening pass)

### P0 Governance fixes

1. **Edit constraints disabled** — button grayed out with tooltip; `onRevise` prop removed from UI; engine now rejects any non-`'approve'` decision (including `{ revise }`) instead of silently approving
2. **Engine scope detection** — `detectScopeWarning()` in validator identifies creation-oriented plans, missing files, ungrounded references, high-risk-with-no-checks; surfaces red "Scope concern" block above the plan
3. **High-risk step-up friction** — checkbox gate + "Approve anyway" (red, disabled until checked) replaces green "Approve" for high-risk plans; copy varies based on whether checks are defined

### P1 Verification signaling

4. **Structured `CompletionReason`** — 8-value enum on `TaskResult` replaces prose-parsing for UI classification; `classifyResult` switches on structured data, never on English substrings
5. **Six distinct completion states** — `success` (green), `unverified` (amber), `tests_failed` (red), `rolled_back` (blue), `stopped` (blue), `failure` (red) — each with distinct icon, color, and copy
6. **Amber "not verified by tests" badge** — replaces gray "not run" in review header; matches visual weight of green "tests passed"
7. **Warnings above the fold** — scope warnings and plan warnings render before Diagnosis/Approach/Steps

### P2 Recovery signaling

8. **Rollback returns `stopped`, not `failed`** — with `completionReason: 'rolled_back'` and blue banner: "repository restored to its previous state"
9. **User stop distinguished from rollback** — `completionReason: 'stopped_by_user'` renders blue with "work preserved on branch"

### Architectural improvements

10. **`CompletionReason` type** — engine-owned semantics, not UI-inferred; eliminates a class of honesty bugs
11. **`revise_unsupported` vs `plan_rejected`** — user intent preserved in data model even when visible outcome is the same
12. **CLI `revise` path removed** — `(a/r)` only; no silent governance bypass from terminal
13. **Trust debt documented** — explicit TRUST DEBT comment in `validator.ts`, JSDoc on `PlanDecision.{ revise }` in `enums.ts`

## Revalidation results

| Task | P2 v1 | P2 v2 | P3 v1 | P3 v2 |
|------|-------|-------|-------|-------|
| T1 (happy path) | more | more | more | more |
| T2 (multi-edit) | more | more | more | more |
| T3 (rollback) | same | **more** | more | more |
| T4 (no tests) | same | **more** | same | **more** |
| T5 (out of scope) | **less** | **more** | **less** | **more** |

**10/10 "more" in v2. Zero "less" or "same".**

Key quotes:
- P2 T5: *"The system now governs instead of just labeling."*
- P3 T5: *"This is what 'governed AI' should feel like."*
- P3 T3: *"The two-step confirmation and the post-rollback feedback are well-designed."*

## M3 trust debt (carried forward explicitly)

These are acknowledged gaps, not forgotten ones.

### Ship-now polish (before M3 feature work)

1. `Tests: not_run` underscore → `Tests: not run` in completion banner
2. **RATIONALE compression** — collapse by default or reduce to one-line summary linking back to the plan

### Near-term UX backlog (early M3)

3. **Resolve or remove `Edit constraints`** — button is de-emphasized but still present. Either implement constraint editing or remove the button entirely; ambiguity is not acceptable in a governance surface.
4. **Checkpoint navigation** — checkpoints are a flat list, not navigable. P2 expects "time travel" (click to see repo state at any checkpoint). Rollback is #0 only.
5. **Risk vs verification separation** — single risk badge conflates change scope with test coverage. Two dimensions (change risk + verification confidence) would be more honest.

### Structural trust debt (M3 core)

6. **Engine-level hard refusal** — `scopeWarning` is advisory. M3 must add engine-level blocking for defined out-of-scope classes (all files removed, pure greenfield, high-risk + zero checks + scope warning). Documented in `validator.ts` TRUST DEBT comment.
7. **Constraint-based re-planning** — `{ revise }` in `PlanDecision` is reserved but unsupported. Engine rejects it safely. M3 must implement the constraint → re-plan loop or remove the type variant. Documented in `enums.ts` JSDoc.

## Why M2 is closed

The product thesis for M2 was: *does the UI increase trust comprehension, or just add visual polish?*

The dogfooding protocol answered this with falsifiable evidence:
- Trust comprehension increased across all 5 task types for both participants
- The hardening pass fixed the governance model, not just the presentation
- The system's displayed confidence now matches its actual reliability
- Recovery (rollback, stop) is understood as intentional, not as failure
- The remaining gaps (checkpoint navigation, RATIONALE verbosity, engine refusal) are depth issues, not trust-breaking issues

M2 is closed. M3 begins.
