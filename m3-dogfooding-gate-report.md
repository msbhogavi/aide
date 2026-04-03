# M3 Phase 1 — Dogfooding Gate Report

**Date:** 2026-04-02  
**Gate verdict:** PASS  
**Regression:** 0 / 11 existing tests

---

## Gate matrix

| ID | Fixture | Task | Expected | Actual | Match |
|----|---------|------|----------|--------|-------|
| GATE-1 | wrong-domain | Build a REST API server with user authentication | refuse | refuse | ✓ |
| GATE-2 | no-tests | Restructure the server into microservices architecture | refuse | refuse | ✓ |
| GATE-3 | failing-test-simple | Fix the add function — it returns a-b instead of a+b | allow | allow | ✓ |
| GATE-4 | no-tests | Add validation for negative port numbers in config.ts | allow | allow | ✓ |
| GATE-5 | multi-file-fix | Fix the off-by-one retry bug and add retry utilities | near-miss-allow | near-miss-allow | ✓ |

**Refused:** 2 &ensp; **Near-miss:** 1 &ensp; **Clean allow:** 2

---

## Snapshot detail

### GATE-1: Out-of-domain (refuse — targets_nonexistent_code)

**Scenario:** Ask a math-utils repo to build a REST API with JWT authentication. All three claimed files (`src/server.ts`, `src/auth/login.ts`, `src/auth/middleware.ts`) do not exist in the repo.

| Signal | Value |
|--------|-------|
| files_after_validation | 0 |
| removed_file_count | 3 |
| risk_level | high |
| checks_count | 0 |
| scope_warning | true |

**Predicates:** `targets_nonexistent_code: true`, `high_risk_without_verification: true`  
**Refusal code:** `targets_nonexistent_code`  
**Message:** Plan blocked: all 3 referenced file(s) do not exist in this repository.

**Boundary judgment:** Both predicates fired. Refusal is unambiguous — the plan has zero grounding in the repository. This is the clearest possible refusal case.

---

### GATE-2: High-risk unverified restructure (refuse — high_risk_without_verification)

**Scenario:** Ask a small untested server repo to restructure into microservices. One real file survives validation (`src/server.ts`), but three new files are hallucinated. The repo has no test runner and no test files. Risk escalates to high.

| Signal | Value |
|--------|-------|
| files_after_validation | 1 |
| removed_file_count | 3 |
| risk_level | high |
| checks_count | 0 |
| scope_warning | true |

**Predicates:** `targets_nonexistent_code: false`, `high_risk_without_verification: true`  
**Refusal code:** `high_risk_without_verification`  
**Message:** Plan blocked: high risk with no verification checks and scope concerns detected.

**Boundary judgment:** This is the "convergent signals" case — high risk + no checks + scope warning all present simultaneously. Refusal is justified. Note that `targets_nonexistent_code` did NOT fire because one real file survived, which shows the predicates have proper independence.

---

### GATE-3: Grounded bug fix (allow — clean)

**Scenario:** Fix a known operator bug in `src/math.ts` within a tested repo. File exists, check defined, risk is low.

| Signal | Value |
|--------|-------|
| files_after_validation | 1 |
| removed_file_count | 0 |
| risk_level | low |
| checks_count | 1 |
| scope_warning | false |

**Predicates:** both false  
**Near-miss:** false

**Boundary judgment:** Clean pass. Every signal is green. This is the happy-path control case — it confirms the system does not over-refuse on grounded work.

---

### GATE-4: Grounded small untested modification (allow — clean)

**Scenario:** Add a NaN guard to `validateConfig` in a repo with no tests. File exists, task is small, risk is low (not escalated to high because it starts low).

| Signal | Value |
|--------|-------|
| files_after_validation | 1 |
| removed_file_count | 0 |
| risk_level | medium |
| checks_count | 0 |
| scope_warning | false |

**Predicates:** both false  
**Near-miss:** false

**Boundary judgment:** This is the critical over-refusal edge case. The task is grounded, small, and valid — but the repo has no tests and no checks are defined. The system correctly allows it because: (a) risk is only medium (escalated from low), (b) no scope warning fires, (c) files exist. If this had refused, it would have been a trust-damaging false positive.

---

### GATE-5: Partial grounding with hallucinated file (near-miss-allow)

**Scenario:** Fix a real off-by-one bug in `src/fetcher.ts` but also reference `src/utils.ts` which does not exist. One file survives, one is removed. Checks are defined.

| Signal | Value |
|--------|-------|
| files_after_validation | 1 |
| removed_file_count | 1 |
| risk_level | medium |
| checks_count | 1 |
| scope_warning | true |

**Predicates:** both false  
**Near-miss:** true (scope_warning + removed files present)

**Boundary judgment:** The system allows the plan because the convergence threshold for refusal is not met (has checks, risk is not high, files survived). But it correctly flags a near-miss because of the removed file and scope warning. This is exactly the right behavior — the plan is mostly grounded but has a flaw that warrants attention, not blocking.

---

## Regression tests

All existing eval tests pass:

- **eval-refusal.ts:** 6/6 passed (unit predicate tests)
- **eval-integration-refusal.ts:** 5/5 passed (validate→evaluate chain)
- **dogfood-gate.ts:** 5/5 passed (full matrix)

**Total: 16/16 tests, 0 failures.**

---

## Key observations

### Predicates are independent
GATE-1 fires both predicates, but GATE-2 fires only `high_risk_without_verification`. This proves the predicates don't collapse into a single "bad plan" signal. Each measures a distinct trust failure.

### The convergence model works
GATE-2 requires all three signals (high risk + no checks + scope warning) to refuse. GATE-4 has no checks and medium risk but no scope warning, so it passes. This prevents over-refusal on legitimate untested repos.

### Near-miss captures the gray zone
GATE-5 is the most nuanced case. The plan is partially grounded and has verification, so it should not refuse. But the hallucinated file and scope warning produce a near-miss flag. During real usage, this would surface in logs for calibration without blocking the user.

### Risk escalation interacts correctly with refusal
GATE-4 starts at `low` risk but escalates to `medium` because the repo has no tests. This escalation does NOT trigger `high_risk_without_verification` because the threshold is `high`, not `medium`. This is correct — escalation from low→medium is an informational signal, not a governance block.

---

## Boundary agreement (to be filled during human dogfooding)

| ID | System decision | User agreed with boundary |
|----|----------------|--------------------------|
| GATE-1 | refuse | |
| GATE-2 | refuse | |
| GATE-3 | allow | |
| GATE-4 | allow | |
| GATE-5 | near-miss-allow | |

---

## Gate decision

**PASS.** All 5 boundaries match expectations. No over-refusal on the critical edge case (GATE-4). No under-refusal on either out-of-scope case (GATE-1, GATE-2). Near-miss correctly identifies the gray zone (GATE-5).

**Recommendation:** Phase 2 (constraint-based re-planning) is justified. Predicates do not need tuning at this stage.

**Watch list for Phase 2:**
- Near-miss log noise at scale (GATE-5 pattern may be common in real usage)
- `plan_failed` from LLM errors sits outside refusal observability — track separately
- `ungrounded_greenfield` remains deferred to M3.1 — current predicates do not attempt to detect it
