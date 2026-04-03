# M3 Closeout: Engine Refusal + Constraint Re-planning + Trust Signaling

**Date closed**: 2026-04-02
**Decision artifacts**: `m3-dogfooding-gate-report.md`, `m3-phase2-e2e/`
**Decision**: All three M3 phases are complete. Evidence spans synthetic tests, live LLM CLI runs, browser/SSE E2E automation, and visual verification of trust-signaling fixes.

---

## What M3 Phases 1–2 set out to prove

Phase 1: The engine can hard-refuse plans that fall outside defined safety boundaries, and that refusal is a **first-class engine state** — not a UI inference, not a thrown error, not a collapsed failure.

Phase 2: Users can revise a rejected plan by submitting constraints, and the engine re-plans from scratch incorporating those constraints — bounded, capped, fresh-call-based, and fully visible across engine, CLI, and UI.

The combined claim: governance decisions originate in the engine and propagate faithfully through every surface, including revision history that survives to the final `TaskResult` for audit.

---

## What was implemented

### Phase 1: Engine Refusal

| Component | Change |
|-----------|--------|
| `shared/enums.ts` | `EngineRefusalCode` type (4 variants) |
| `shared/types.ts` | `EngineRefusal`, `RefusalSignalSnapshot`, `RefusalPredicateOutcomes`, `RefusalEvaluation` interfaces; `PlanGenerationOutcome` discriminated union; `CompletionReason` extended with `engine_refused`, `plan_revision_limit` |
| `engine/plan/validator.ts` | `evaluateRefusal()` — always returns a `RefusalEvaluation` capturing signal snapshot, predicate outcomes, near-miss status |
| `engine/plan/planner.ts` | `generatePlan` returns `PlanGenerationOutcome`; stderr logging for refusals and near-misses |
| `engine/task/task-manager.ts` | Handles `outcome.kind === 'refused'` with structured `TaskResult` |
| `ui/App.tsx` | `ResultClass: 'refused'`; distinct gray banner; refusal signal detail |
| `ui/styles.css` | `.result-banner.refused`, `.refusal-detail` |
| `cli/commands/run.ts` | Distinct refusal output with signal list; exit code 1 |
| `fixtures/wrong-domain/` | New fixture for out-of-domain refusal testing |

### Phase 2: Constraint Re-planning

| Component | Change |
|-----------|--------|
| `shared/enums.ts` | `PlanDecision` JSDoc updated; `{ revise: string }` is now supported |
| `shared/types.ts` | `planRevisionHistory` on `TaskResult`; `plan_revision_limit` completion reason |
| `engine/plan/planner.ts` | `MAX_PLAN_REVISIONS = 3`; `rebuildContext()` accumulates all revision notes as binding constraints from `originalContext`; `formatUserPrompt` includes "Prior revision feedback" section |
| `engine/task/task-manager.ts` | Revision loop: `for (revision = 0; revision <= MAX_PLAN_REVISIONS)`; `revisionTrail` threaded through **all** post-approval exits (7 sites) |
| `cli/server/bridge.ts` | `planRevisionCount` on session; `revisionIndex` broadcast on `plan_ready` and SSE replay |
| `ui/views/PlanReview.tsx` | "Revise with constraints" button, constraint textarea, "Plan v2" badge, `htmlFor`/`id` label association |
| `ui/App.tsx` | `handlePlanRevise` callback; `setPhase('planning')` on revise |
| `cli/commands/run.ts` | `(a)pprove / (e)dit constraints / (r)eject` prompt; constraint input; re-planning spinner |

---

## Issues found and fixed during implementation

| # | Issue | Severity | Fix |
|---|-------|----------|-----|
| 1 | `rebuildContext()` only appended latest constraint, not all prior ones | Structural | Rebuild from `originalContext` with `revisionHistory.map(r => r.note)` as explicit constraints |
| 2 | SSE reconnect path dropped `revisionIndex` — UI lost plan version on refresh | Structural | `addSSEClient` replay now includes `revisionIndex: session.planRevisionCount` |
| 3 | `eval-revision-loop.ts` overstated coverage — tested `rebuildContext` in isolation, not the actual loop | Integrity | Complete rewrite: Part 1 (7 unit tests for `rebuildContext`), Part 2 (7 integration tests via `simulateRevisionLoop` harness mirroring `runTask` control flow) |
| 4 | `planRevisionHistory` dropped on all 7 post-approval execution paths | Structural | `revisionTrail` computed once after plan approval, threaded through every subsequent `TaskResult` return |
| 5 | `<label>` not associated with revise textarea — broke Playwright `get_by_label()` and screen readers | Accessibility | Added `htmlFor="revise-constraint"` and `id="revise-constraint"` |
| 6 | UI served stale build during E2E test — showed "Edit constraints" instead of "Revise with constraints" | Procedural | `vite build` before server restart; documented as a lesson |

---

## Evidence chain

### Phase 1: Refusal boundary

| Evidence | Location | Result |
|----------|----------|--------|
| Unit tests: `evaluateRefusal` | `packages/engine/tests/eval-refusal.ts` | 6/6 passed |
| Integration tests: `validatePlan` → `evaluateRefusal` chain | `packages/engine/tests/eval-integration-refusal.ts` | 5/5 passed |
| Dogfooding gate: 5-case boundary matrix | `packages/engine/tests/dogfood-gate.ts`, `m3-dogfooding-gate-report.md` | 5/5 boundaries correct |
| Critical edge case: grounded + small + untested + valid → allowed | GATE-4 | Correct (no over-refusal) |
| Near-miss logging: partial grounding → warn, not refuse | GATE-5 | Correct |

### Phase 2: Constraint re-planning

| Evidence | Location | Result |
|----------|----------|--------|
| `rebuildContext` unit tests (accumulation, idempotency) | `packages/engine/tests/eval-revision-loop.ts` Part 1 | 7/7 passed |
| Revision loop simulation (revise→approve, revise→reject, limit, refusal-during-revision, constraint accumulation) | `packages/engine/tests/eval-revision-loop.ts` Part 2 | 7/7 passed |
| Live LLM CLI revise flow | User manual run | Passed: revised plan regenerated, constraint honored, `planRevisionHistory` in final result |
| Browser/SSE E2E: Playwright automation | `m3-phase2-e2e/revise-e2e.py` | 11/11 checks passed |

### E2E screenshots (browser proof)

| Screenshot | What it proves |
|------------|---------------|
| `m3-phase2-e2e/03_first_plan.png` | First plan: "Approve" / "Revise with constraints" / "Reject" — no "Plan v" badge |
| `m3-phase2-e2e/05_revise_textarea.png` | Constraint textarea appears with "Submit constraint" and "Cancel" |
| `m3-phase2-e2e/06_replanning.png` | UI transitions to planning spinner after constraint submission |
| `m3-phase2-e2e/09_plan_v2_verified.png` | Revised plan shows **"Plan v2"** badge; diagnosis text differs from v1 (fresh LLM call confirmed) |
| `m3-phase2-e2e/13_final_result.png` | Green success banner: "Task completed. Tests: pass." — full lifecycle complete |

### Test totals

30/30 tests passed across all suites. 0 linter errors. All 4 packages compile cleanly.

---

## Phase 3: Trust Signaling + Polish

| Item | Category | What changed |
|------|----------|-------------|
| `Tests: not run` wording | Trust-signaling | `task-manager.ts` emits human-readable `not run` instead of raw `not_run` enum |
| Risk vs verification badge separation | Trust-signaling | `PlanReview.tsx` shows verification as its own badge: "automated checks defined" (blue) / "no automated verification" (amber), separate from risk |
| Final checkpoint verification state | Trust-signaling | `ExecutionProgress.tsx` shows `not run` on the final checkpoint instead of suppressing it; intermediate checkpoints still suppress correctly |
| RATIONALE collapse | Polish | `ReviewDecision.tsx` wraps rationale in a `<details>` element, collapsed by default; diff, files, and action buttons are immediately visible |

---

## Why M3 is closed

The product claim for M3 was: *governance decisions — refusal and revision — originate in the engine and propagate faithfully to every surface, with audit-quality persistence; and the system's displayed confidence matches its actual reliability.*

This is now verified across all three phases:

- **Refusal** is a first-class engine outcome with structured signals, not a thrown error or UI inference. The dogfooding gate proved the boundary is calibrated (2 correct refusals, 2 correct allows, 1 correct near-miss).
- **Revision** is bounded (MAX_PLAN_REVISIONS = 3), fresh-call-based (not conversation continuation), constraint-explicit (accumulated as binding constraints from original context), and visible in engine state, CLI output, and UI (Plan v2 badge, planning spinner, revision history in final result).
- **Revision history** survives to the final `TaskResult` across all 11 exit paths (4 planning-side + 7 post-approval), making the "first-class for audit" claim structurally true.
- **All three surfaces** (engine+CLI, engine+SSE+UI) have been exercised end-to-end with live LLM calls, not just simulation.
- **Trust signaling** now separates risk from verification, uses human-readable status text, shows verification state on the final checkpoint, and collapses verbose rationale. These were classified as trust-calibration quality (not cosmetic polish) based on M2 dogfooding evidence showing users misread raw enum values and conflated badges.

### Structural observations (not blocking, documented for future reference)

- `status: 'failed'` for engine refusal is semantically imprecise — `TaskStatus` lacks a `'refused'` variant. Consumers should rely on `completionReason: 'engine_refused'`. Consider adding a `'refused'` status if analytics require separation.
- `plan_revision_limit` maps to `ResultClass: 'stopped'` in UI — acceptable but could have its own visual treatment if revision-limit tasks become common.

---

## M3.1 trust debt (next milestone)

These are the known structural gaps that remain after M3. They are not polish — they are engine-level trust model limitations.

1. **Task-category recognition** — the engine has no concept of non-modification requests. Informational/explanatory tasks produce edit plans instead of being recognized as a different task type. This is a deeper problem than refusal predicates: before the engine decides *what* to change, it should determine *whether change is what's being asked for*.
2. **`ungrounded_greenfield` refusal** — deferred until `domainTermOverlap` and `dependencyAnchorMatch` signals are validated with real usage data. Requires instrumentation (item 3) first.
3. **`domainTermOverlap` instrumentation** — log-only, no behavioral change. Prerequisite for calibrating greenfield refusal predicates.
4. **Checkpoint navigation / per-checkpoint rollback** — UX feature, not trust debt. Deferred to M4.
