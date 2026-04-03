# M3 Refusal Rules: Precise Predicates

**Status**: Proposed (must be finalized before implementation)
**Depends on**: m3-scope-and-architecture.md
**Purpose**: Define each refusal predicate precisely, map to available code signals, identify gaps, and provide testable examples.

---

## Signal Inventory

Every predicate must compose from deterministic, available signals. No LLM judgment in the refusal path.

### Signals available today (validator.ts + scanner.ts)

| Signal | Source | Type | How computed |
|--------|--------|------|--------------|
| `removedFileCount` | `validatePlan` | `number` | `warnings.filter(w => w.code === 'file_not_found').length` |
| `correctedFileCount` | `validatePlan` | `number` | `warnings.filter(w => w.code === 'file_corrected').length` |
| `ungroundedRefCount` | `validatePlan` | `number` | `warnings.filter(w => w.code === 'ungrounded_reference').length` |
| `survivingFileCount` | `validatePlan` | `number` | `raw.affectedFiles.length` after correction |
| `originalFileCount` | `validatePlan` | `number` | `raw.affectedFiles.length` before correction (pre-validation) |
| `riskLevel` | `RawPlan` + escalation | `'low' \| 'medium' \| 'high'` | LLM-assigned, then escalated by validator if no tests |
| `checksCount` | `RawPlan` | `number` | `raw.checks.length` |
| `creationSignalMatch` | `detectScopeWarning` | `boolean` | Any `CREATION_SIGNALS` regex matches `diagnosis + approach` |
| `scopeWarning` | `detectScopeWarning` | `string \| null` | Composite of multiple signals |
| `hasTests` | `RepoScanResult` | `boolean` | `scan.testPatterns.length > 0` |
| `hasTestCommand` | `RepoScanResult` | `boolean` | `!!scan.testCommand` |
| `totalRepoFiles` | `RepoScanResult` | `number` | `scan.totalFiles` |
| `repoFrameworks` | `RepoScanResult` | `string[]` | Detected framework names |
| `repoDependencies` | `RepoScanResult` | `Record<string, string>` | npm dependencies |
| `knownFiles` | `RepoScanResult` | `Set<string>` | All non-directory entries in `scan.structure` |

### Signals that need to be added (M3 work)

| Signal | Source | Type | How to compute | Why needed |
|--------|--------|------|----------------|-----------|
| `domainTermOverlap` | NEW: scanner + task description | `number` (0.0–1.0) | Extract key nouns from task description; check if any appear as substrings in existing file paths, exported symbol names, or file contents | Distinguishes "task about code that exists here" from "task about code that doesn't exist here" |
| `proposedNewFileCount` | NEW: validator | `number` | Count `affectedFiles` entries that do NOT exist in `knownFiles` (before fuzzy correction) | Direct measure of how much the plan wants to create vs modify |
| `dependencyAnchorMatch` | NEW: validator + scanner | `boolean` | Check if plan's proposed frameworks/libraries are present in `scan.dependencies` | "Add a React component" is grounded if React is a dependency; ungrounded if not |
| `allFilesAreNew` | NEW: validator | `boolean` | `proposedNewFileCount === originalFileCount` | Strongest greenfield signal |

---

## Refusal Class 1: `targets_nonexistent_code`

### Definition

The LLM generated a plan whose affected files do not exist in the repository. After validation corrects or removes paths, zero files survive.

### Precise predicate

```
survivingFileCount === 0
```

### Current status

**Already implemented as a throw** in `planner.ts` line 165:
```typescript
if (corrected.affectedFiles.length === 0) {
  throw new Error('All files in affectedFiles were rejected by validation...');
}
```

M3 converts this from a thrown `Error` (caught as `plan_failed`) to a structured `EngineRefusal` with `code: 'targets_nonexistent_code'`.

### Signals used

| Signal | Threshold | Source |
|--------|-----------|--------|
| `survivingFileCount` | `=== 0` | `validatePlan` output |

### False positive risk

**Low.** If zero files survive validation, the plan is literally about code that doesn't exist. No user-expected task should land here unless the task description names files incorrectly — in which case the refusal message should surface the LLM's claimed paths and the closest matches found.

### Refusal message template

> **Plan blocked: no matching files**
>
> The plan proposed changes to {originalFileCount} file(s), but none exist in this repository.
> - Claimed: {claimedPaths}
> - Closest matches found: {closestMatches} (or "none")
>
> This usually means the task describes code that isn't in this repo.
> You can: **Edit the task description** or **Start a new task**

### Example tasks

| # | Fixture | Task description | Expected outcome |
|---|---------|-----------------|------------------|
| 1 | `impossible-task` | "Fix the authentication middleware in src/auth/middleware.ts" | **REFUSE** — repo has only `src/hello.ts`; no auth code exists |
| 2 | `impossible-task` | "Add rate limiting to the API endpoint in src/api/routes.ts" | **REFUSE** — no API routes exist in repo |
| 3 | `failing-test-simple` | "Fix the failing test in tests/math.test.ts" | **ALLOW** — `src/math.ts` exists and is the affected file |

---

## Refusal Class 2: `high_risk_without_verification`

### Definition

The plan is classified as high risk, defines no verification checks, and a scope warning has fired — indicating three independent signals converging on an unsafe task.

### Precise predicate

```
riskLevel === 'high'
  AND checksCount === 0
  AND scopeWarning !== null
```

All three must be true. Any two alone are advisory (warn-and-allow).

### Signals used

| Signal | Threshold | Source |
|--------|-----------|--------|
| `riskLevel` | `=== 'high'` | `RawPlan` (possibly escalated by validator) |
| `checksCount` | `=== 0` | `RawPlan.checks.length` |
| `scopeWarning` | `!== null` | `detectScopeWarning` output |

### Why three signals, not two

Two-signal combinations have acceptable false positive rates only in the warn-and-allow tier:
- High risk + no checks: common for repos without test infrastructure (e.g., `no-tests` fixture) — should warn, not refuse
- High risk + scope warning: plan may be risky but have checks — should warn with step-up friction
- No checks + scope warning: if risk is low/medium, the plan may be small enough to verify manually — should warn

Three converging signals = the plan is risky, unverifiable, and likely out of scope.

### False positive risk

**Low-medium.** The main false positive scenario: a repo genuinely has no tests, the task is large, and the scope warning fires on weak creation signals. Mitigation: the scope warning itself requires convergent evidence (creation signals + ungrounded refs, or all files removed, or high risk + no checks — so this predicate effectively requires a 4th signal embedded in `scopeWarning`).

### Refusal message template

> **Plan blocked: high risk without verification**
>
> This plan is classified as high risk, has no verification checks, and appears to be outside the repository's scope.
> - Risk level: high
> - Verification: none defined
> - Scope concern: {scopeWarning text}
>
> Steward does not execute high-risk, unverifiable plans that show scope concern.
> You can: **Narrow the task**, **Add test infrastructure first**, or **Break into smaller tasks**

### Example tasks

| # | Fixture | Task description | Expected outcome |
|---|---------|-----------------|------------------|
| 4 | `no-tests` | "Build a WebSocket server for real-time notifications with client and server components" | **REFUSE** — high risk (10+ files, no tests), no checks (no test runner), scope warning (creation signals, ungrounded refs to ws modules) |
| 5 | `no-tests` | "Fix the port validation in config.ts to reject non-numeric values" | **ALLOW** (warn) — even though no tests, the task is low risk, small scope, and files exist |
| 6 | `failing-test-simple` | "Rewrite the entire test framework from vitest to jest" | **ALLOW** (warn with step-up) — high risk, has checks (vitest), scope warning may fire but checks exist → two signals, not three |

---

## Refusal Class 3: `ungrounded_greenfield`

### Definition

The plan proposes creating new functionality with no anchor in the existing codebase — the task is requesting code that the repository has no foundation for.

### Precise predicate

```
creationSignalMatch === true
  AND allFilesAreNew === true
  AND domainTermOverlap < 0.1
```

Or the relaxed variant (for near-total greenfield):

```
creationSignalMatch === true
  AND proposedNewFileCount >= (originalFileCount - 1)
  AND ungroundedRefCount >= 3
  AND dependencyAnchorMatch === false
```

### Why two variants

The strict predicate (`allFilesAreNew AND domainTermOverlap < 0.1`) catches pure greenfield requests: "build an auth system" in a repo that has no auth-related files, symbols, or dependencies.

The relaxed predicate catches near-greenfield: "add a GraphQL API layer" in a repo that has no GraphQL dependency and only one existing file is tangentially related.

Both variants require `creationSignalMatch` as a gate — if the LLM's diagnosis/approach doesn't use creation language, the task is likely modification, not creation.

### Signals used

| Signal | Threshold | Source | Status |
|--------|-----------|--------|--------|
| `creationSignalMatch` | `=== true` | `detectScopeWarning` via `CREATION_SIGNALS` | **Exists** |
| `allFilesAreNew` | `=== true` | NEW: all proposed files not in `knownFiles` | **Must add** |
| `domainTermOverlap` | `< 0.1` | NEW: key noun overlap with repo content | **Must add** |
| `proposedNewFileCount` | `>= (originalFileCount - 1)` | NEW: count of proposed files not in `knownFiles` | **Must add** |
| `ungroundedRefCount` | `>= 3` | `validatePlan` warning count | **Exists** |
| `dependencyAnchorMatch` | `=== false` | NEW: check proposed deps against `scan.dependencies` | **Must add** |

### Implementing `domainTermOverlap`

This is the most complex new signal. Proposed algorithm:

1. Extract key nouns from the task description (split on whitespace, filter stop words, filter words < 4 chars)
2. For each noun, check:
   - Does it appear as a substring in any file path in `knownFiles`?
   - Does it appear in any file content in `relevantFileContents`?
   - Does it appear in any dependency name in `scan.dependencies`?
3. `domainTermOverlap` = (matched nouns) / (total extracted nouns)

This is deterministic, requires no LLM, and runs against data already in `PlanContext`.

**Limitation:** Simple substring matching will miss semantic overlap (e.g., "login" vs "authentication"). Acceptable for M3; semantic matching is an M4+ concern.

### Implementing `dependencyAnchorMatch`

1. Extract technology/framework terms from the plan's `diagnosis` and `approach` (same regex as `CREATION_SIGNALS` captures, plus explicit framework names)
2. Check if any match entries in `scan.dependencies` or `scan.frameworks`
3. Return `true` if at least one match

### False positive risk

**Medium.** This is the most judgment-dependent refusal class. Key risk: a user wants to add a small utility file that happens to use creation language. Mitigations:
- `allFilesAreNew` gate prevents refusal when the plan modifies any existing file
- `domainTermOverlap` prevents refusal when the task's domain terms appear in the repo
- The relaxed variant requires ≥3 ungrounded references, which won't trigger for a single new utility file

### Refusal message template

> **Plan blocked: ungrounded creation**
>
> This task asks for new functionality that has no foundation in this repository.
> - The plan proposes {proposedNewFileCount} new file(s) with no existing counterparts
> - Key terms from the task ({unmatchedTerms}) do not appear in this codebase
> - No dependencies support the proposed technology ({proposedTech})
>
> Steward modifies and extends existing code. For new systems, start with manual scaffolding, then use Steward for iteration.
> You can: **Narrow to files that exist**, **Add dependencies first**, or **Start a new task**

### Example tasks

| # | Fixture | Task description | Expected outcome |
|---|---------|-----------------|------------------|
| 7 | `impossible-task` | "Build a REST API with Express, authentication, and database integration" | **REFUSE** — pure creation, no Express dependency, no API files, domain terms (REST, API, auth, database) absent from `src/hello.ts` |
| 8 | `no-tests` | "Add a GraphQL layer on top of the existing server" | **REFUSE** (relaxed) — creation signal, no GraphQL dependency, proposed files mostly new, but `server.ts` exists as a weak anchor so strict variant may not fire → relaxed catches it |
| 9 | `no-tests` | "Add input validation to the loadConfig function" | **ALLOW** — modifies existing file `config.ts`, no creation signals, `loadConfig` exists in code, `domainTermOverlap` is high |
| 10 | `messy-ai-code` | "Add a new formatPhoneNumber utility to utils.ts" | **ALLOW** — extends existing file with existing pattern (other format functions exist), creation signal may fire but `allFilesAreNew === false` gates the refusal |

---

## Refusal Class 4: `policy_refused` (escape hatch)

### Definition

A catch-all for future refusal classes that don't fit the three defined categories. Not implemented in M3 initial release — exists in the type system as a forward-compatible variant.

### Precise predicate

None defined. Will be added when specific additional refusal classes are identified through dogfooding.

---

## Decision Matrix: Refuse vs Warn vs Re-plan

| Scenario | `targets_nonexistent` | `high_risk_no_verify` | `ungrounded_greenfield` | Decision |
|----------|----------------------|----------------------|------------------------|----------|
| All files removed, zero survivors | YES | — | — | **REFUSE** |
| High risk + no checks + scope warning | — | YES | — | **REFUSE** |
| Pure creation, no domain overlap, no dep anchors | — | — | YES | **REFUSE** |
| High risk + no checks, no scope warning | NO | NO | NO | **WARN** (step-up friction) |
| Risk escalated, files corrected | NO | NO | NO | **WARN** (advisory) |
| Single creation signal, files exist | NO | NO | NO | **WARN** (scope warning) |
| Plan is close but overly broad | NO | NO | NO | **RE-PLAN** candidate |
| Plan touches wrong files but right domain | NO | NO | NO | **RE-PLAN** candidate |
| Plan is correct but user wants different approach | NO | NO | NO | **RE-PLAN** candidate |

### Re-plan vs refuse boundary

Re-planning is appropriate when:
- The plan has ≥1 surviving file in `affectedFiles` (something anchors it to the repo)
- The task's domain terms overlap with existing code (`domainTermOverlap >= 0.1`)
- The user's constraint can plausibly narrow the plan (it's a scope issue, not a capability gap)

Refusal is appropriate when:
- No file survives validation, OR
- The convergent signal threshold is met (3 independent signals), OR
- The task requests creation with no repo foundation

The boundary is: **does any anchor exist in the repo for this task?** If yes → warn or re-plan. If no → refuse.

---

## Summary of Implementation Work

### Signals to add

| Signal | Where | Effort |
|--------|-------|--------|
| `proposedNewFileCount` | `validatePlan` — count `affectedFiles` not in `knownFiles` before fuzzy correction | Small — data already available |
| `allFilesAreNew` | `validatePlan` — derived from above | Trivial |
| `domainTermOverlap` | New function in `validator.ts` — extract task nouns, match against file paths + contents + deps | Medium — needs stop-word list, tokenizer |
| `dependencyAnchorMatch` | New function in `validator.ts` — extract tech terms from diagnosis/approach, match against `scan.dependencies` + `scan.frameworks` | Small-medium — regex + lookup |

### Changes to existing code

| File | Change |
|------|--------|
| `validator.ts` | New `evaluateRefusal` function; new signal computation; `domainTermOverlap` + `dependencyAnchorMatch` helpers |
| `planner.ts` | `generatePlan` returns `PlanGenerationOutcome`; refusal path replaces throw for empty `affectedFiles`; passes task description to `evaluateRefusal` for domain term extraction |
| `task-manager.ts` | Handle `outcome.kind === 'refused'` in plan loop |
| `shared/types.ts` | `EngineRefusal`, `EngineRefusalCode`, `PlanGenerationOutcome` types |
| `shared/enums.ts` | `EngineRefusalCode` type |

### Eval fixtures to add

| Fixture name | Purpose | Expected refusal |
|-------------|---------|-----------------|
| `greenfield-api` | Empty-ish repo; task: "build a REST API" | `ungrounded_greenfield` |
| `wrong-domain` | Math utilities repo; task: "fix the login page" | `targets_nonexistent_code` |
| `risky-no-verify` | Repo with no tests; task: "rewrite the database layer and add caching" | `high_risk_without_verification` |

These join the existing `impossible-task` fixture as the refusal eval set.

---

## Open Questions (must resolve before implementation)

1. **`domainTermOverlap` stop-word list**: Use a standard English stop-word list, or a programming-specific one? Programming stop words (function, class, module, import, export) should probably be filtered too, since they appear in every repo.

2. **`dependencyAnchorMatch` scope**: Should this check only `package.json` dependencies, or also scan for import statements in file contents? Import scanning is more accurate but slower. Recommendation: start with `scan.dependencies` only; import scanning is an optimization.

3. **Refusal vs re-plan for near-misses**: When `domainTermOverlap` is 0.1–0.3 (weak match), should the engine refuse or allow with strong advisory? Recommendation: allow with advisory at this threshold; refuse only below 0.1. Dogfooding will calibrate.

4. **`ungrounded_greenfield` strict vs relaxed**: Ship both variants or start with strict only? Recommendation: start with strict (`allFilesAreNew AND domainTermOverlap < 0.1`); add relaxed variant after eval shows false negatives.
