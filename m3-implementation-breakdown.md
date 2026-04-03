# M3 Implementation Breakdown

**Status**: Ready for implementation
**Depends on**: m3-scope-and-architecture.md, m3-refusal-rules.md
**Ordering principle**: Ship refusal first, then re-planning. Within refusal, ship the simpler predicates first.

---

## Phase 1: Engine Refusal — Simple Predicates

Ship `targets_nonexistent_code` and `high_risk_without_verification`. These use only existing signals.

### 1.1 Schema / State Changes

**`packages/shared/src/enums.ts`**

Add `EngineRefusalCode` type:

```typescript
export type EngineRefusalCode =
  | 'targets_nonexistent_code'
  | 'high_risk_without_verification'
  | 'ungrounded_greenfield'   // reserved, not evaluated yet
  | 'policy_refused';         // escape hatch, not evaluated yet
```

**`packages/shared/src/types.ts`**

Add `EngineRefusal` and `PlanGenerationOutcome`:

```typescript
export interface EngineRefusal {
  code: EngineRefusalCode;
  message: string;
  signals?: string[];
}

export type PlanGenerationOutcome =
  | { kind: 'plan'; plan: Plan }
  | { kind: 'refused'; refusal: EngineRefusal };
```

Extend `CompletionReason`:

```typescript
export type CompletionReason =
  | 'accepted_verified'
  | 'accepted_unverified'
  | 'accepted_tests_failed'
  | 'rolled_back'
  | 'stopped_by_user'
  | 'plan_rejected'
  | 'revise_unsupported'
  | 'plan_failed'
  | 'execution_failed'
  | 'engine_refused';        // NEW
```

Extend `TaskResult`:

```typescript
export interface TaskResult {
  // ... existing fields ...
  refusal?: EngineRefusal;   // NEW: populated when completionReason is engine_refused
}
```

**Files touched**: `packages/shared/src/enums.ts`, `packages/shared/src/types.ts`

### 1.2 Engine Changes

**`packages/engine/src/plan/validator.ts`**

Add `evaluateRefusal` function after `detectScopeWarning`:

```typescript
export function evaluateRefusal(
  raw: RawPlan,
  warnings: PlanWarning[],
  scopeWarning: string | null,
): EngineRefusal | null {
  // Class 1: targets_nonexistent_code
  // Predicate: survivingFileCount === 0
  if (raw.affectedFiles.length === 0) {
    const removedFiles = warnings
      .filter(w => w.code === 'file_not_found')
      .map(w => w.original)
      .filter(Boolean);
    return {
      code: 'targets_nonexistent_code',
      message: `All referenced files were removed by validation — the plan targets code that does not exist in this repository.`,
      signals: removedFiles as string[],
    };
  }

  // Class 2: high_risk_without_verification
  // Predicate: riskLevel === 'high' AND checksCount === 0 AND scopeWarning !== null
  if (
    raw.riskLevel === 'high' &&
    raw.checks.length === 0 &&
    scopeWarning !== null
  ) {
    return {
      code: 'high_risk_without_verification',
      message: `This plan is high risk, has no verification checks, and appears outside the repository's scope.`,
      signals: [
        `Risk: ${raw.riskLevel}`,
        `Checks: none`,
        `Scope: ${scopeWarning}`,
      ],
    };
  }

  return null;
}
```

Export `evaluateRefusal` alongside `validatePlan`. No changes to `validatePlan` itself — `evaluateRefusal` runs after validation using its outputs.

**`packages/engine/src/plan/planner.ts`**

Change return type of `generatePlan`:

```
Before:  export async function generatePlan(...): Promise<Plan>
After:   export async function generatePlan(...): Promise<PlanGenerationOutcome>
```

Replace the existing throw for empty `affectedFiles` (line 165–169) and add refusal evaluation after validation:

```typescript
const { plan: corrected, warnings, scopeWarning } = validatePlan(
  { ...validated },
  context.scan,
  context.relevantFileContents,
);

const refusal = evaluateRefusal(corrected, warnings, scopeWarning);
if (refusal) {
  return { kind: 'refused', refusal };
}

return {
  kind: 'plan',
  plan: {
    id: crypto.randomUUID(),
    taskId,
    // ... same as current Plan construction ...
  },
};
```

The existing `affectedFiles.length === 0` throw is subsumed by the `targets_nonexistent_code` refusal class.

**`packages/engine/src/task/task-manager.ts`**

Replace the current `generatePlan` call (lines 49–65) with outcome handling:

```typescript
let outcome: PlanGenerationOutcome;
try {
  outcome = await generatePlan(taskId, context);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  callbacks.onError({ phase: 'planning', message, recoverable: false });
  return {
    taskId, status: 'failed', plan: null, checkpoints: [],
    branch: null, summary: `Planning failed: ${message}`,
    testStatus: null, completionReason: 'plan_failed',
  };
}

if (outcome.kind === 'refused') {
  return {
    taskId, status: 'failed', plan: null, checkpoints: [],
    branch: null, summary: outcome.refusal.message,
    testStatus: null, completionReason: 'engine_refused',
    refusal: outcome.refusal,
  };
}

const plan = outcome.plan;
```

Everything after `const plan = outcome.plan` stays unchanged.

**Files touched**: `validator.ts`, `planner.ts`, `task-manager.ts`

### 1.3 Bridge Changes

**`packages/cli/src/server/bridge.ts`**

No structural changes needed. The `task_complete` event already broadcasts full `TaskResult` (line 93). The new `refusal` field and `engine_refused` reason flow through automatically.

One addition: when a refusal happens, no `plan_ready` event is emitted (engine never calls `onPlanReady`), so the UI goes directly from `planning` phase to `complete` phase via `task_complete`. The late-join replay (lines 142–150) handles this correctly because `session.currentPlan` stays `null` and `session.result` gets populated.

**Files touched**: None required for Phase 1 (contract is backwards-compatible).

### 1.4 UI Changes

**`packages/ui/src/App.tsx`**

Add `engine_refused` to `classifyResult`:

```typescript
type ResultClass = 'success' | 'unverified' | 'tests_failed' | 'rolled_back'
  | 'stopped' | 'refused' | 'failure';   // NEW: 'refused'

function classifyResult(r: CompletionResult): ResultClass {
  switch (r.completionReason) {
    case 'accepted_verified': return 'success';
    case 'accepted_unverified': return 'unverified';
    case 'accepted_tests_failed': return 'tests_failed';
    case 'rolled_back': return 'rolled_back';
    case 'stopped_by_user': return 'stopped';
    case 'engine_refused': return 'refused';     // NEW
    case 'plan_rejected':
    case 'revise_unsupported':
    case 'plan_failed':
    case 'execution_failed':
    default: return 'failure';
  }
}
```

Add refusal rendering in the completion banner:

```tsx
{resultClass === 'refused' && '\u26D4 '}

{resultClass === 'refused'
  ? result.summary   // refusal message is self-contained
  : resultClass === 'unverified'
    ? `${result.summary} — changes applied but not verified by tests`
    : /* ... existing branches ... */
```

Add recovery buttons for refusal (Edit task + New task):

```tsx
{resultClass === 'refused' && result.refusal?.signals && (
  <div className="refusal-detail">
    <ul>
      {result.refusal.signals.map((s, i) => <li key={i}>{s}</li>)}
    </ul>
  </div>
)}
<div className="btn-row">
  {resultClass === 'refused' && (
    <button className="btn primary" onClick={handleNewTask}>Narrow scope & retry</button>
  )}
  <button className="btn primary" onClick={handleNewTask}>New Task</button>
</div>
```

**`packages/ui/src/styles.css`**

Add refusal banner style (distinct from failure — not red):

```css
.result-banner.refused {
  background: var(--surface-raised);
  border-left: 4px solid var(--text-muted);
  color: var(--text);
}

.refusal-detail {
  margin: 8px 0;
  padding: 8px 12px;
  background: var(--surface);
  border-radius: 4px;
  font-size: 13px;
}

.refusal-detail ul {
  margin: 0;
  padding-left: 20px;
}
```

**Files touched**: `App.tsx`, `styles.css`

### 1.5 CLI Changes

**`packages/cli/src/commands/run.ts`**

The CLI calls `runTask` directly. Refusal returns `status: 'failed'` with `completionReason: 'engine_refused'`. Current code (lines 116–118) prints the summary and exits with code 1, which is acceptable for now.

Optional improvement: detect `engine_refused` and print a distinct message:

```typescript
if (result.completionReason === 'engine_refused') {
  printInfo(`Plan blocked: ${result.summary}`);
  if (result.refusal?.signals) {
    result.refusal.signals.forEach(s => printInfo(`  • ${s}`));
  }
  printInfo('Narrow the task or try a different approach.');
  process.exit(1);
}
```

**Files touched**: `run.ts` (optional — existing behavior is acceptable)

### 1.6 Eval Additions

Add two new fixtures alongside `impossible-task`:

**`fixtures/wrong-domain/`** — Math utilities repo with task: "fix the login page"
- `src/math.ts` with add/subtract/multiply
- `package.json` with no auth-related deps
- Expected: `targets_nonexistent_code` — LLM references auth files that don't exist

**`fixtures/risky-no-verify/`** — Server repo with no tests, broad task
- `src/server.ts`, `src/config.ts` (copy from `no-tests` fixture)
- `package.json` with no test script
- Task: "Rewrite the server to support clustering, add a health check endpoint, and implement graceful shutdown"
- Expected: `high_risk_without_verification` — high risk + no checks + scope warning fires

Add a simple eval script (`packages/engine/tests/refusal.test.ts` or similar) that:
1. Runs `scanRepo` on each fixture
2. Builds a `PlanContext`
3. Calls `generatePlan` (mocked LLM returning fixture-specific responses)
4. Asserts the outcome is `{ kind: 'refused' }` with the expected refusal code

**Files to create**: `fixtures/wrong-domain/`, `fixtures/risky-no-verify/`, refusal test file

---

## Phase 2: Constraint Re-planning

Ship the `{ revise }` loop. Depends on Phase 1 being complete (refusal must work before re-planning can work, since a revised plan might hit a refusal boundary).

### 2.1 Schema / State Changes

**`packages/shared/src/types.ts`**

Add `plan_revision_limit` to `CompletionReason`:

```typescript
export type CompletionReason =
  | /* ... existing ... */
  | 'plan_revision_limit';   // NEW
```

Add revision history to `TaskResult`:

```typescript
export interface TaskResult {
  // ... existing fields ...
  planRevisionHistory?: Array<{ at: string; note: string }>;  // NEW
}
```

**`packages/shared/src/enums.ts`**

Update JSDoc on `PlanDecision` to reflect that `{ revise }` is now supported:

```typescript
/**
 * { revise } submits constraints for re-planning. The engine generates
 * a new plan incorporating the constraint text. Capped at MAX_PLAN_REVISIONS.
 */
export type PlanDecision = 'approve' | 'reject' | { revise: string };
```

Remove the `revise_unsupported` variant from `CompletionReason` (or deprecate — can be removed since all consumers switch on it explicitly).

**Files touched**: `types.ts`, `enums.ts`

### 2.2 Engine Changes

**`packages/engine/src/plan/planner.ts`**

Add revision history to `PlanContext`:

```typescript
export interface PlanContext {
  taskDescription: string;
  constraints: string[];
  scan: RepoScanResult;
  relevantFileContents: Record<string, string>;
  revisionHistory?: Array<{ at: string; note: string }>;  // NEW
}
```

Update `formatUserPrompt` to include revision history:

```typescript
if (context.revisionHistory && context.revisionHistory.length > 0) {
  parts.push('## Prior revision feedback (the user rejected previous plans)');
  for (const rev of context.revisionHistory) {
    parts.push(`- [${rev.at}]: "${rev.note}"`);
  }
  parts.push('Address this feedback in your new plan. Do NOT repeat the same approach that was rejected.');
}
```

Add `rebuildContext` helper:

```typescript
export function rebuildContext(
  base: PlanContext,
  revisionHistory: Array<{ at: string; note: string }>,
): PlanContext {
  const latestConstraint = revisionHistory[revisionHistory.length - 1]?.note;
  return {
    ...base,
    constraints: latestConstraint
      ? [...base.constraints, latestConstraint]
      : base.constraints,
    revisionHistory,
  };
}
```

**`packages/engine/src/task/task-manager.ts`**

Replace the single plan-approval block (lines 67–83) with a revision loop:

```typescript
const MAX_PLAN_REVISIONS = 3;
let revisionHistory: Array<{ at: string; note: string }> = [];
let planContext = context;
let plan: Plan | undefined;

for (let revision = 0; revision <= MAX_PLAN_REVISIONS; revision++) {
  let outcome: PlanGenerationOutcome;
  try {
    outcome = await generatePlan(taskId, planContext);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    callbacks.onError({ phase: 'planning', message, recoverable: false });
    return {
      taskId, status: 'failed', plan: null, checkpoints: [],
      branch: null, summary: `Planning failed: ${message}`,
      testStatus: null, completionReason: 'plan_failed',
    };
  }

  if (outcome.kind === 'refused') {
    return {
      taskId, status: 'failed', plan: null, checkpoints: [],
      branch: null, summary: outcome.refusal.message,
      testStatus: null, completionReason: 'engine_refused',
      refusal: outcome.refusal,
      planRevisionHistory: revisionHistory.length > 0 ? revisionHistory : undefined,
    };
  }

  plan = outcome.plan;
  const decision = await callbacks.onPlanReady(plan);

  if (decision === 'approve') {
    plan.status = 'approved';
    break;
  }

  if (decision === 'reject') {
    return {
      taskId, status: 'failed', plan, checkpoints: [],
      branch: null, summary: 'Plan rejected by user.',
      testStatus: null, completionReason: 'plan_rejected',
      planRevisionHistory: revisionHistory.length > 0 ? revisionHistory : undefined,
    };
  }

  // { revise: string }
  if (typeof decision === 'object' && 'revise' in decision) {
    if (revision === MAX_PLAN_REVISIONS) {
      return {
        taskId, status: 'failed', plan, checkpoints: [],
        branch: null,
        summary: `Plan could not be refined within ${MAX_PLAN_REVISIONS} attempts. Consider breaking into smaller tasks.`,
        testStatus: null, completionReason: 'plan_revision_limit',
        planRevisionHistory: revisionHistory,
      };
    }
    revisionHistory.push({ at: new Date().toISOString(), note: decision.revise });
    planContext = rebuildContext(planContext, revisionHistory);
    continue;
  }
}

if (!plan || plan.status !== 'approved') {
  return {
    taskId, status: 'failed', plan: plan ?? null, checkpoints: [],
    branch: null, summary: 'Plan not approved.',
    testStatus: null, completionReason: 'plan_rejected',
  };
}

// ... execution continues unchanged from here ...
```

**Files touched**: `planner.ts`, `task-manager.ts`

### 2.3 Bridge Changes

**`packages/cli/src/server/bridge.ts`**

The bridge already supports multiple `onPlanReady` calls — the callback creates a new promise each time (lines 61–66). Multiple `plan_ready` events will be broadcast naturally.

One change needed: late-join replay (lines 142–144) should send the **latest** plan. Currently `session.currentPlan` is overwritten on each `onPlanReady` call, so this works automatically.

Add `planRevisionCount` to session for optional UI metadata:

```typescript
export interface TaskSession {
  // ... existing ...
  planRevisionCount: number;  // NEW
}
```

Increment on each `plan_ready` broadcast:

```typescript
async onPlanReady(plan: Plan): Promise<PlanDecision> {
  session.currentPlan = plan;
  session.planRevisionCount++;
  broadcast(session, 'plan_ready', {
    ...plan,
    revisionIndex: session.planRevisionCount,  // UI can show "Plan v2 of 3"
  });
  // ...
}
```

**Files touched**: `bridge.ts`

### 2.4 UI Changes

**`packages/ui/src/views/PlanReview.tsx`**

Replace disabled "Edit constraints" button with working "Revise" flow:

```tsx
// NEW state
const [showRevise, setShowRevise] = useState(false);
const [constraint, setConstraint] = useState('');

// NEW prop
interface Props {
  plan: Plan & { revisionIndex?: number };
  onApprove: () => void;
  onReject: () => void;
  onRevise: (constraint: string) => void;   // NEW
}
```

Replace the disabled button:

```tsx
<button className="btn" onClick={() => setShowRevise(true)}>
  Revise with constraints
</button>
```

Add constraint input (shown when `showRevise` is true):

```tsx
{showRevise && (
  <div className="revise-input">
    <textarea
      value={constraint}
      onChange={e => setConstraint(e.target.value)}
      placeholder="e.g., 'Only modify files in src/api/', 'Add tests for the change', 'Don't touch the auth module'"
      rows={3}
    />
    <div className="btn-row">
      <button
        className="btn primary"
        onClick={() => { onRevise(constraint); setShowRevise(false); setConstraint(''); }}
        disabled={!constraint.trim()}
      >
        Submit constraint
      </button>
      <button className="btn" onClick={() => setShowRevise(false)}>Cancel</button>
    </div>
  </div>
)}
```

Show revision count when `plan.revisionIndex > 1`:

```tsx
{plan.revisionIndex && plan.revisionIndex > 1 && (
  <span className="badge">Plan v{plan.revisionIndex}</span>
)}
```

**`packages/ui/src/App.tsx`**

Add `handlePlanRevise` callback:

```typescript
const handlePlanRevise = useCallback((constraint: string) => {
  if (sessionId) {
    submitDecision(sessionId, { revise: constraint });
    setPhase('planning');  // show spinner while re-planning
  }
}, [sessionId]);
```

Pass to `PlanReview`:

```tsx
<PlanReview
  plan={plan}
  onApprove={handlePlanApprove}
  onReject={handlePlanReject}
  onRevise={handlePlanRevise}   // NEW
/>
```

Add `plan_revision_limit` to `classifyResult`:

```typescript
case 'plan_revision_limit': return 'failure';
// render message: "Plan could not be refined. Consider breaking into smaller tasks."
```

**`packages/ui/src/styles.css`**

Add revise input styles:

```css
.revise-input {
  margin-top: 12px;
  padding: 12px;
  background: var(--surface);
  border-radius: 6px;
  border: 1px solid var(--border);
}

.revise-input textarea {
  width: 100%;
  font-family: var(--font);
  font-size: 14px;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg);
  color: var(--text);
  resize: vertical;
}
```

**Files touched**: `PlanReview.tsx`, `App.tsx`, `styles.css`

### 2.5 CLI Changes

**`packages/cli/src/commands/run.ts`**

Re-add revise option to the plan prompt:

```typescript
async onPlanReady(plan: Plan): Promise<PlanDecision> {
  spinner.stop();
  printPlan(plan);
  const choice = await ask('  Your choice (a/e/r): ');
  if (choice === 'a') return 'approve';
  if (choice === 'e') {
    const constraint = await ask('  Constraint: ');
    return { revise: constraint };
  }
  return 'reject';
}
```

**Files touched**: `run.ts`

### 2.6 Eval Additions

Add re-planning eval to refusal test file:
- Task on `messy-ai-code` fixture: "Refactor processData to use early returns" → approve
- Same task but with constraint "Only change the first 3 lines" → re-plan should produce a narrower plan
- Assert revision history is carried and plan changes between iterations

---

## Phase 3: Ship-now Polish (from M2 closeout)

These can be done in parallel with Phase 2 or immediately after Phase 1.

### 3.1 `Tests: not_run` underscore fix

**File**: `packages/engine/src/task/task-manager.ts` line 224
**Change**: `Task complete — tests: ${testStatus}` → `Task complete — tests: ${testStatus.replace('_', ' ')}`

Also check `ReviewDecision.tsx` and `App.tsx` for any remaining `not_run` with underscore in display copy.

### 3.2 RATIONALE collapse

**File**: `packages/ui/src/views/ReviewDecision.tsx`
**Change**: Wrap rationale section in a `<details>` element, collapsed by default:

```tsx
<details>
  <summary>Rationale</summary>
  <pre>{review.rationale}</pre>
</details>
```

### 3.3 Remove "Edit constraints" button

**File**: `packages/ui/src/views/PlanReview.tsx`
**Change**: After Phase 2, the disabled "Edit constraints" button is replaced by the working "Revise with constraints" button. If Phase 2 hasn't shipped yet, simply delete the disabled button entirely — it adds ambiguity.

### 3.4 Risk vs verification badge separation

**File**: `packages/ui/src/views/PlanReview.tsx`
**Change**: Split single risk badge into two:

```tsx
<span className={`badge ${plan.riskLevel}`}>{plan.riskLevel} risk</span>
<span className={`badge ${plan.checks.length > 0 ? 'verified' : 'not_run'}`}>
  {plan.checks.length > 0 ? `${plan.checks.length} check(s)` : 'no checks'}
</span>
```

---

## Rollout Order

| Step | What ships | Gate | Risk |
|------|-----------|------|------|
| **1a** | Schema changes (`EngineRefusal`, `PlanGenerationOutcome`, `engine_refused` in `CompletionReason`) | Type-checks pass across all packages | None — additive types |
| **1b** | `evaluateRefusal` in validator + `generatePlan` returns `PlanGenerationOutcome` | Existing tests still pass; new refusal unit tests pass | Low — refusal predicates are conservative |
| **1c** | `runTask` handles `outcome.kind === 'refused'` | Manual test: run `impossible-task` fixture, verify refusal | Low — existing flows unchanged |
| **1d** | UI refusal banner + CLI refusal output | Manual test: run refusal task through UI and CLI | Low — new visual path, no regression risk |
| **1e** | Eval fixtures + refusal test suite | Tests green | None |
| — | **Phase 1 dogfooding checkpoint** | Run 3–5 refusal tasks through UI with 1 person. Verify: refusal feels like policy, not crash. No false refusals on existing M2 tasks. | — |
| **2a** | `PlanContext.revisionHistory` + `formatUserPrompt` revision section + `rebuildContext` | Unit test: revision history appears in prompt | Low |
| **2b** | `runTask` plan-revision loop with `MAX_PLAN_REVISIONS` | Integration test: 3 revise cycles → approve works; 4th cycle → `plan_revision_limit` | Medium — control flow change |
| **2c** | Bridge `revisionIndex` metadata | Manual test: multiple `plan_ready` SSE events | Low |
| **2d** | UI revise flow (constraint input, revision count, planning spinner) | Manual test: revise → new plan appears | Medium — new interaction |
| **2e** | CLI revise option (`a/e/r`) | Manual test: revise in terminal | Low |
| — | **Phase 2 dogfooding checkpoint** | Run 5 tasks through revise flow. Verify: constraints produce different plans, UI shows iteration clearly, terminal parity maintained. | — |
| **3a–d** | Polish items (underscore fix, rationale collapse, badge split) | Visual check | Low |
| — | **M3 dogfooding protocol** | Same structure as M2: P1/P2/P3 sessions with trust comprehension measurement. 7 tasks: M2's 5 + 1 refusal task + 1 revise task. Decision rule: all participants at "same" or "more" on all tasks. | — |

---

## What This Does NOT Include

- `ungrounded_greenfield` refusal class — deferred to M3.1 per user guidance. Log `scopeWarning` + `creationSignalMatch` data during Phase 1 to build evidence for predicate calibration.
- `domainTermOverlap` signal — not implemented until greenfield refusal is needed and predicates are validated
- Checkpoint navigation / per-checkpoint rollback — M3 UX backlog, not structural debt
- Multi-model routing — M4
- Repo memory / conventions — M4

---

## Decision Log

| Decision | Rationale |
|----------|-----------|
| Ship refusal before re-planning | Refusal establishes the safety boundary; re-planning operates within it. If re-planning lands first, a revised plan could still execute an out-of-scope task. |
| Defer `ungrounded_greenfield` | Predicate depends on signals (`domainTermOverlap`, `dependencyAnchorMatch`) that are hard to reason about when they misfire. Ship simple predicates, log data, revisit. |
| Fresh LLM call per revision, not conversation | Reproducible; no hidden state; constraints are explicit in the prompt. Prevents conversational drift. |
| `MAX_PLAN_REVISIONS = 3` | Noor's analysis: trust erodes when effort > plan quality gain. Three cycles is enough to narrow scope; more suggests wrong task granularity. Configurable constant, not hardcoded. |
| Refusal banner is neutral/gray, not red | Refusal is deliberate policy, not failure. Red banner conflates the two. Noor: refusal must be a third visual family. |
| `engine_refused` status is `'failed'` | Pragmatic: the task didn't produce output. But UI classifies it as `refused`, not `failure`, for copy and icon purposes. If analytics need separation, add a distinct `TaskStatus` variant later. |
| CLI refusal exits with code 1 | Refusal means no work was done. Non-zero exit code is correct for scripting. Distinct message distinguishes from crash. |
| Phase 1 dogfooding before Phase 2 | Refusal boundary must be validated independently. If refusal over-fires, re-planning can't compensate. |
