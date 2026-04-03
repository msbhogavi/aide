# M3 Scope & Architecture: Engine Governance + Constraint Re-planning

**Status**: Proposed
**Depends on**: M2-closeout.md (closed 2026-04-02)
**Agents consulted**: Atlas (architecture), Noor (behavioral grounding)

---

## Thesis

M2 proved the governance UI increases trust comprehension. But M2's governance is UI-compensated: the engine generates plans for tasks it shouldn't attempt, and the UI adds friction to make up for it. M3 moves governance into the engine, where it belongs.

Two structural changes:
1. **Engine-level hard refusal** — the engine blocks defined out-of-scope task classes before plan approval
2. **Constraint-based re-planning** — users can reject a plan with constraints, and the engine generates a new plan

Both changes must increase trust calibration (Lee & See, 2004): users trust the system more when it refuses appropriately, and trust it less when it allows things it shouldn't. The goal is calibrated trust, not maximum trust.

---

## 1. Task Classification: Refuse / Warn / Re-plan

Every task the engine encounters falls into one of three categories. These are not UI labels — they are engine-level outcomes that determine the control flow.

### Hard Refusal (engine blocks, no approval path)

The engine determines the task should not run and returns a structured refusal. No `Plan` is generated for approval. No `Approve` button appears.

**Defined refusal classes:**

| Code | Trigger | Current evidence |
|------|---------|-----------------|
| `targets_nonexistent_code` | All `affectedFiles` removed by validation — plan targets code that does not exist in the repo | `planner.ts` already throws when `corrected.affectedFiles.length === 0` (line 165); M3 converts this from a throw to a structured `EngineRefusal` |
| `high_risk_without_verification` | `riskLevel === 'high'` AND `checks.length === 0` AND `scopeWarning` fired | Three independent signals converging = high confidence the task is unsafe. Currently advisory via `detectScopeWarning` (validator.ts 263–265) |
| `ungrounded_greenfield` | Creation signals detected in diagnosis/approach AND ≥3 ungrounded file references AND no existing file anchors the plan | Currently heuristic via `CREATION_SIGNALS` regex (validator.ts 225–232); needs a "no matching patterns" predicate (not yet implemented — Atlas flagged as uncertainty) |

**Behavioral requirement (Noor):** Refusal must feel like a deliberate policy decision, not a system failure. The user must be able to distinguish "the engine determined this task is out of scope" from "the engine crashed." Refusal messages must contain: (1) phase + verdict, (2) which refusal class, (3) what in the task/repo triggered it, (4) what the user can do next.

**Trust risk:** Over-refusal causes under-trust. Measurable via: false refusal rate on labeled eval set, post-refusal edit rate (users successfully recover), and trust transfer (refusal on bad tasks doesn't reduce willingness to use the tool on good tasks).

### Warn and Allow (engine generates plan, UI adds friction)

The engine detects elevated risk but the task is within scope. A `Plan` is generated with `scopeWarning` and/or `warnings`. The UI surfaces these above the fold and may require step-up friction (high-risk checkbox from M2).

**Stays in this category:**
- Risk escalated due to missing test coverage (but files exist and plan is grounded)
- File paths corrected by fuzzy matching (plan is approximately right)
- Single creation signal without convergent evidence

**Behavioral requirement:** Advisory warnings are the "I'm not sure but you decide" channel. The UI must keep this visually and behaviorally distinct from hard refusal. Users who ignore warnings and approve are exercising informed agency, not bypassing governance.

### Re-plan Candidate (user rejects with constraints, engine tries again)

The user sees a plan, determines it's wrong or too broad, and provides constraints for a new attempt. The engine re-generates the plan with accumulated constraints.

**When to suggest re-planning vs task decomposition:**
- **Re-plan**: scope is almost right but one dimension is wrong ("don't touch auth/", "add tests first", "only modify the API layer")
- **Decompose**: plan has many unrelated file clusters or independent outcomes that can't be bounded by a single constraint

**Behavioral requirement (Noor):** Re-planning is a continuation of Plan Evaluation (JTBD), not a new task. The UI must show what changed from the prior plan, what constraint was applied, and frame re-planning as iteration — not failure or restart.

---

## 2. Engine Refusal Architecture

### Where the decision lives

| Layer | Responsibility |
|-------|---------------|
| `validatePlan` (validator.ts) | Owns the **rule predicates**: computes warnings, scopeWarning, and now `EngineRefusal | null` for each refusal class. Same module, next to existing `detectScopeWarning`. |
| `generatePlan` (planner.ts) | Owns the **outcome**: after validation, decides advisory (return `Plan`) vs refused (return `EngineRefusal`). Returns `PlanGenerationOutcome` discriminated union instead of `Plan | throw`. |
| `runTask` (task-manager.ts) | Owns the **orchestration**: maps `PlanGenerationOutcome.refused` to `TaskResult` with `completionReason: 'engine_refused'`. No policy logic here. |

### Why not throw?

The existing throw for empty `affectedFiles` (planner.ts 165) maps to the bridge's generic `execution_failed` path. Structured refusal via `PlanGenerationOutcome` lets the UI use the same `switch (completionReason)` pattern from M2 and render a distinct refusal surface — not an error banner.

### Data contract: what the UI receives

On hard refusal, the UI receives a `task_complete` SSE event with:
- `completionReason: 'engine_refused'`
- `plan: null` (no approvable plan exists)
- `refusal: { code, message, signals }` (structured, machine-readable)

No `plan_ready` event is emitted. No approval affordance appears.

### Advisory vs refusal in the type system

- **Advisory**: `Plan` is returned with `scopeWarning: string | null`. User can approve (subject to M2 step-up friction). Existing behavior, unchanged.
- **Refusal**: `PlanGenerationOutcome.kind === 'refused'`. No `Plan` object. Separate `EngineRefusal` type with `code` from `EngineRefusalCode` enum. Clean separation — no overloading of `scopeWarning` to mean both "warning" and "blocked."

---

## 3. Constraint Re-planning Architecture

### End-to-end data flow

```
User submits task
  → Engine scans repo
  → Engine generates plan (PlanGenerationOutcome)
  
  if outcome.kind === 'refused':
    → Return TaskResult(engine_refused)
    → UI shows refusal surface with recovery options
    → DONE
  
  if outcome.kind === 'plan':
    → Emit plan_ready SSE event
    → User reviews plan
    
    loop (up to MAX_PLAN_REVISIONS):
      decision = await onPlanReady(plan)
      
      if decision === 'approve':
        → break → proceed to execution
      
      if decision === 'reject':
        → Return TaskResult(plan_rejected)
        → DONE
      
      if decision === { revise: constraintText }:
        → Append constraint to revision history
        → Rebuild PlanContext with accumulated constraints
        → Re-generate plan (fresh LLM call, not conversation continuation)
        → Re-validate
        → if outcome.kind === 'refused': return engine_refused
        → Emit plan_ready SSE event with new plan
        → continue loop
    
    if loop exhausted:
      → Return TaskResult(plan_revision_limit)
      → DONE
  
  Execute approved plan (unchanged from M2)
```

### Key decisions

**Fresh LLM call, not conversation continuation.** Each re-plan is a standalone `callLLM` with the full `formatUserPrompt(context)` — context now includes accumulated constraints and optional compact revision history. Lower complexity than multi-turn thread IDs; reproducible from `EngineOptions` alone. The existing `formatUserPrompt` already emits constraints (planner.ts 253–255), so revision constraints naturally flow into the prompt.

**MAX_PLAN_REVISIONS = 3.** Configurable constant. Noor's analysis: trust erodes when user effort rises faster than plan quality. Three cycles is enough to narrow scope; more suggests the task needs decomposition, not more constraints.

**Revision history is carried.** Each revision note is stored as `{ at: string; note: string }` and appended to the prompt as `## Prior revision feedback`. This gives the LLM grounding on what the user already rejected and why — reducing plan oscillation.

### runTask control flow change

Current: linear `plan → approve → execute` (task-manager.ts 47–83).
Target: plan-revision loop wrapping the approval gate. Execution flow after approval is unchanged.

```
// Pseudocode for the plan loop in runTask
let revisionHistory: Array<{ at: string; note: string }> = [];
let planContext = buildPlanContext(scan, options);
let revisionCount = 0;

planLoop:
while (revisionCount <= MAX_PLAN_REVISIONS) {
  const outcome = await generatePlanOutcome(taskId, planContext);
  
  if (outcome.kind === 'refused') {
    return { ...refusalResult(outcome.refusal) };
  }
  
  const plan = outcome.plan;
  const decision = await callbacks.onPlanReady(plan);
  
  if (decision === 'approve') {
    plan.status = 'approved';
    break planLoop;
  }
  
  if (decision === 'reject') {
    return { ...rejectedResult(plan) };
  }
  
  // { revise: string }
  revisionHistory.push({ at: new Date().toISOString(), note: decision.revise });
  planContext = rebuildContext(planContext, revisionHistory);
  revisionCount++;
}

if (revisionCount > MAX_PLAN_REVISIONS) {
  return { ...revisionLimitResult() };
}

// proceed to execution (unchanged)
```

---

## 4. New Types and Contracts

### `packages/shared/src/enums.ts`

```typescript
export type EngineRefusalCode =
  | 'targets_nonexistent_code'
  | 'ungrounded_greenfield'
  | 'high_risk_without_verification'
  | 'policy_refused';
```

### `packages/shared/src/types.ts`

```typescript
export interface EngineRefusal {
  code: EngineRefusalCode;
  message: string;
  signals?: string[];
}

export type PlanGenerationOutcome =
  | { kind: 'plan'; plan: Plan }
  | { kind: 'refused'; refusal: EngineRefusal };

// CompletionReason — extend existing union
export type CompletionReason =
  | 'accepted_verified'
  | 'accepted_unverified'
  | 'accepted_tests_failed'
  | 'rolled_back'
  | 'stopped_by_user'
  | 'plan_rejected'
  | 'revise_unsupported'   // deprecated once revise is implemented; remove in same release
  | 'plan_failed'
  | 'execution_failed'
  | 'engine_refused'        // NEW: engine blocked the task class
  | 'plan_revision_limit';  // NEW: user exhausted re-plan attempts

// TaskResult — extend existing interface
export interface TaskResult {
  taskId: string;
  status: TaskStatus;
  plan: Plan | null;
  checkpoints: Checkpoint[];
  branch: string | null;
  summary: string | null;
  testStatus: TestStatus | null;
  completionReason: CompletionReason;
  refusal?: EngineRefusal;                              // NEW: set when engine_refused
  planRevisionHistory?: Array<{ at: string; note: string }>;  // NEW: revision audit trail
}
```

### `packages/engine/src/plan/validator.ts`

```typescript
// New export alongside validatePlan
export function evaluateRefusal(
  raw: RawPlan,
  scan: RepoScanResult,
  warnings: PlanWarning[],
  scopeWarning: string | null,
): EngineRefusal | null {
  // Check each refusal class in priority order
  // Return structured refusal or null (advisory only)
}
```

### `packages/engine/src/plan/planner.ts`

```typescript
// Replace: export async function generatePlan(...): Promise<Plan>
// With:    export async function generatePlan(...): Promise<PlanGenerationOutcome>
```

---

## 5. How Outcomes Appear in Engine State and UI State

| Outcome | `CompletionReason` | Engine state | UI surface |
|---------|-------------------|--------------|------------|
| **Hard refusal** | `engine_refused` | `TaskResult` with `plan: null`, `refusal: { code, message, signals }` | Distinct refusal view (not red failure banner). Shows: verdict, reason, what triggered it, recovery options (edit task / narrow scope / new task). |
| **Advisory warning** | (not terminal — plan proceeds) | `Plan` with `scopeWarning` and/or `warnings` | Yellow/red scope warning above the fold. High-risk step-up checkbox if applicable. Same as M2. |
| **Plan approved after revise** | `accepted_verified` / `accepted_unverified` / `accepted_tests_failed` | `TaskResult` with `planRevisionHistory` populated | Normal completion banners from M2. Revision history available in task detail. |
| **Plan rejected (no revise)** | `plan_rejected` | `TaskResult` with `plan` attached | "Plan rejected by user." Same as M2. |
| **Revise limit reached** | `plan_revision_limit` | `TaskResult` with `planRevisionHistory` | Distinct banner: "Plan could not be refined within N attempts. Consider breaking this into smaller tasks." Not styled as failure (blue/neutral). |
| **Revise succeeds** | (not terminal — loop continues) | New `plan_ready` SSE event | Plan Review view updates with new plan. Delta from prior plan visible. Revision count shown. |

### Refusal UI (Noor's requirements)

The refusal surface is a **third visual family** — distinct from both success/completion (green/amber/blue) and failure (red):

- **Not a red failure banner** — refusal is deliberate policy, not a crash
- **Not a warning that can be overridden** — no Approve path
- **Contains**: (1) "Plan blocked" verdict, (2) refusal class in product language, (3) grounding (what in the task/repo triggered it), (4) recovery actions
- **Recovery options**: Edit task description, Narrow scope, Start new task

### Re-plan UI (Noor's requirements)

The re-plan flow is a **continuation of Plan Evaluation**, not a restart:

- Show delta from prior plan (what changed, what constraint addressed)
- Show revision count (e.g., "Plan v2 of 3")
- Constraint input should bind to what the plan proposed (file paths, risk posture, success criteria) — not free-form essay
- When MAX_PLAN_REVISIONS is reached, suggest task decomposition

---

## 6. Module Boundary Impact

| Module | Changes | Notes |
|--------|---------|-------|
| `packages/shared` | `CompletionReason` extended, new `EngineRefusal`, `EngineRefusalCode`, `PlanGenerationOutcome` types, `TaskResult` extended | Breaking change for consumers that exhaustively switch on `CompletionReason` |
| `packages/engine/validator` | New `evaluateRefusal` function alongside existing `validatePlan` | Rule predicates for each refusal class |
| `packages/engine/planner` | `generatePlan` returns `PlanGenerationOutcome` instead of `Plan` | Existing throw for empty `affectedFiles` replaced by structured refusal |
| `packages/engine/task-manager` | Plan-revision loop in `runTask`; refusal mapping to `TaskResult` | Largest control flow change |
| `packages/cli/bridge` | Multiple `plan_ready` SSE events per session; `task_complete` gains `refusal` field | Clients must handle re-plan replays |
| `packages/cli/run` | New `(e)` option for revise in terminal prompt; constraint input | CLI must support `{ revise }` if we want parity |
| `packages/ui/App` | New `engine_refused` and `plan_revision_limit` in `classifyResult`; refusal view component | New visual family for refusal |
| `packages/ui/PlanReview` | Revise button replaces disabled "Edit constraints"; constraint input; revision count display | Core re-plan UX surface |

**Unchanged:** Execution flow after plan approval. Checkpoint system. Rollback. Review decision. Test runner. Git worktree management.

---

## 7. Implementation Sequence

### Phase 1: Engine refusal (structural trust debt #1)

1. Define `EngineRefusalCode` and `EngineRefusal` types in shared
2. Implement `evaluateRefusal` in validator.ts with the three defined refusal classes
3. Change `generatePlan` to return `PlanGenerationOutcome`
4. Update `runTask` to handle `outcome.kind === 'refused'`
5. Add `engine_refused` to `CompletionReason`; extend `TaskResult`
6. Update bridge to emit refusal via `task_complete` SSE
7. Build refusal UI surface
8. Build refusal view in CLI

### Phase 2: Constraint re-planning (structural trust debt #2)

1. Implement plan-revision loop in `runTask` with `MAX_PLAN_REVISIONS`
2. Extend `PlanContext` to carry revision history
3. Update `formatUserPrompt` to include revision constraints and history
4. Re-enable `{ revise }` path in engine (remove `revise_unsupported` rejection)
5. Add `plan_revision_limit` to `CompletionReason`
6. Update bridge for multiple `plan_ready` events
7. Build revise UX in PlanReview (constraint input, revision count, plan delta)
8. Add `(e)` revise option back to CLI with constraint prompt

### Phase 3: Ship-now polish + near-term UX (from M2 closeout)

1. `Tests: not_run` → `Tests: not run` in completion banner
2. RATIONALE collapse by default
3. Remove or implement `Edit constraints` button (replaced by revise flow)
4. Risk vs verification separation (two badges instead of one)

---

## 8. Success Criteria

### Refusal calibration (testable)

- False refusal rate < 5% on a labeled eval set of 50+ tasks (mix of in-scope and out-of-scope)
- Users can state why a task was refused without mistaking it for a system failure (comprehension test)
- Post-refusal recovery rate > 80% (users successfully edit and resubmit or start a new task)
- Trust on in-scope tasks does not decrease after experiencing refusal on out-of-scope tasks

### Re-planning effectiveness (testable)

- ≥70% of revise attempts produce a plan the user approves within 3 cycles
- Time-to-acceptable-plan with revise is lower than reject + retype task
- Users can explain what changed between plan versions (comprehension test)
- Revision limit reached < 15% of revise attempts (if higher, constraints UX needs work)

### Overall M3 trust (testable)

- Trust comprehension on out-of-scope tasks (M2 Task 5 equivalent) stays at "more" with engine refusal
- Trust comprehension on in-scope tasks is not degraded by new refusal/re-plan machinery
- Terminal flow remains equivalent (no regression from M2 control baseline)

---

## 9. Risks and Open Questions

| Risk | Mitigation |
|------|-----------|
| Over-refusal: system blocks tasks users expect it to handle | Conservative refusal classes (3 defined, all require convergent signals); eval set with false-positive monitoring |
| `ungrounded_greenfield` predicate is underspecified | Atlas flagged: "no matching patterns" metric does not exist in code. Must define before implementing. Start with conservative: creation signals + ≥3 ungrounded refs + zero grounded files. |
| Re-plan loop becomes implicit chat | Fresh LLM call per revision (not conversation continuation); structured constraints, not free-form; hard cap at 3 |
| Multiple `plan_ready` SSE events confuse late-joining clients | Bridge replay logic (bridge.ts 142–144) must track latest plan version, not just first |
| CLI revise UX is clunky in terminal | Acceptable for M3; CLI is the control surface, not the primary UX. Keep parity but don't over-invest. |

---

## 10. What M3 Does NOT Include

- Multi-model routing (strong model for planning, fast for summaries) — M4
- Repo memory / convention persistence — M4
- PR handoff with rationale — M4
- VS Code extension — M4
- Checkpoint navigation / per-checkpoint rollback — deferred from M3 (UX backlog, not structural debt)
- Progressive disclosure for RATIONALE — ships as polish in Phase 3 but is not a thesis-level change
