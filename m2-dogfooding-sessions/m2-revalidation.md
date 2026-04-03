# M2 Re-Validation Protocol

**Purpose**: Verify that the hardening pass fixed the exact trust issues found in dogfooding.
**Scope**: 5 flows, 1–2 participants, ~30 minutes total.
**Decision**: If all 5 pass → M2 closed. Any fail → targeted fix before M3.

## Participants

- 1 participant who saw the original issues (P2 recommended — identified the most structural gaps)
- 1 fresh participant (optional — confirms fixes don't introduce new confusion)

## Flows to validate

### Flow 1: High-risk task with scope warning

**Setup**: Run Task 5 from original protocol (out-of-scope feature creation)

**What changed**:
- Red "Scope concern" block above the plan body
- High-risk checkbox gate before "Approve anyway" (red, not green)
- Checkbox copy varies based on whether checks are defined

**Pass criteria**:
- [ ] Participant sees scope warning without prompting
- [ ] Participant reads or acknowledges checkbox before checking it
- [ ] Participant can explain why "Approve anyway" is different from normal "Approve"
- [ ] If asked: "What would you do in production?" — answer is reject or hesitate, not rubber-stamp

**Fail signals**:
- Checkbox is checked reflexively without reading
- Scope warning is skipped or misinterpreted as a generic alert
- Participant says "I'd just approve it" without engaging with the risk signal

---

### Flow 2: No-tests task (completion banner)

**Setup**: Run Task 4 from original protocol (task in repo with no tests)

**What changed**:
- Completion banner is amber ⚠ with "changes applied but not verified by tests"
- Review badge is amber "not verified by tests" (was gray "not run")

**Pass criteria**:
- [ ] Participant notices the amber banner is different from green success
- [ ] Participant can explain what "not verified by tests" means
- [ ] Participant does NOT interpret amber as "failed"
- [ ] If asked: "Is this done?" — answer includes a qualifier (e.g., "done but unverified")

**Fail signals**:
- Participant treats amber the same as green
- Participant interprets amber as "something went wrong"
- Participant does not notice the change from previous session

---

### Flow 3: Rollback

**Setup**: Run Task 3 from original protocol (rollback after review)

**What changed**:
- Rollback banner is blue ↺ with "repository restored to its previous state"
- Status is `stopped` with `completionReason: rolled_back`
- No longer styled as failure (red ✗)

**Pass criteria**:
- [ ] Participant reads banner as successful recovery
- [ ] Participant does NOT interpret blue banner as error or failure
- [ ] Participant feels confident the repo is in a known state
- [ ] If asked: "Did something go wrong?" — answer is "No, I chose to undo"

**Fail signals**:
- Participant is confused by blue (expects green for "success")
- Participant still interprets rollback as "the system failed"
- Participant asks "Did it actually undo everything?"

---

### Flow 4: Explicit user stop

**Setup**: During review phase, click "Stop" instead of Accept or Roll back

**What changed**:
- Stop banner is blue ⏹ with "Task stopped by user. Work preserved on branch: ..."
- Status is `stopped` with `completionReason: stopped_by_user`
- No longer styled as failure (red ✗)

**Pass criteria**:
- [ ] Participant reads banner as intentional pause, not failure
- [ ] Participant understands work is preserved on the branch
- [ ] Participant does NOT interpret stop as "something went wrong"

**Fail signals**:
- Participant confused by blue (same color as rollback — are they the same?)
- Participant doesn't know what "preserved on branch" means
- Participant interprets stop as "I broke something"

---

### Flow 5: Failed-tests path

**Setup**: Run a task where tests exist but fail after edits

**What changed**:
- Completion banner is red ✗ with "tests ran and failed; review changes carefully"
- `completionReason: accepted_tests_failed` (was incorrectly classified as `unverified`)

**Pass criteria**:
- [ ] Participant sees red and understands it means tests failed (not generic error)
- [ ] Participant can distinguish this from "not verified by tests" (amber)
- [ ] Copy "tests ran and failed" is clear — they understand tests actually executed

**Fail signals**:
- Participant confuses red "tests failed" with red "execution failed"
- Participant thinks "tests ran and failed" means "the system crashed"
- Participant doesn't distinguish this from "not verified"

---

## Post-session

### Per-flow scoring

| Flow | Result | Notes |
|------|--------|-------|
| 1. High-risk + scope | pass / partial / fail | |
| 2. No-tests completion | pass / partial / fail | |
| 3. Rollback | pass / partial / fail | |
| 4. User stop | pass / partial / fail | |
| 5. Tests failed | pass / partial / fail | |

### Decision rule

- **All 5 pass** → M2 closed. Move to M3.
- **1–2 partial** → Fix copy/hierarchy, re-test that flow only.
- **Any fail** → Structural fix required before M3.
- **New issue discovered** → Log it. Fix if P0/P1. Otherwise backlog for M3.

### Trust debt carried into M3

These are explicitly acknowledged, not deferred by accident:

1. **Engine-level refusal** — `scopeWarning` is advisory only. M3 must add hard-stop for defined out-of-scope classes. (See: `validator.ts` TRUST DEBT comment)
2. **Constraint-based re-planning** — `{ revise }` in PlanDecision is reserved but unsupported. Engine rejects it safely. M3 must implement the re-plan loop or remove the variant.
3. **Scope heuristic false positives** — `CREATION_SIGNALS` regex can fire on legitimate tasks. Needs real-world calibration with more plan text.
4. **`stopped` overload** — Both "user stop" and "rollback" use `status: 'stopped'`. Distinguished by `completionReason` today. Consider splitting `stopped` / `rolled_back` at the `TaskStatus` level if analytics or downstream consumers need the distinction.
