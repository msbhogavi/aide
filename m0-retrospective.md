# M0 Retrospective — Plan Generation Loop

**Completed:** April 1, 2026  
**Scope:** CLI → repo scan → LLM plan → user approval gate  
**Provider:** Cisco Circuit AI (GPT-4.1 via Azure-style OpenAI proxy)

---

## What M0 Proved

The core product loop works: a user gives Steward a concrete task and gets back a grounded, inspectable plan before anything changes. The system scans the repo, calls an LLM with structured context, validates the output against reality, and presents it for human approval.

This is the "magic moment" from the product spec: *"It already understood my repo and gave me a safe, reviewable plan before changing anything."*

## What Worked

**Validation-as-architecture.** The post-plan validator (`validator.ts`) is not a bolt-on. It catches hallucinated file paths, escalates risk when tests are missing, and checks that cited symbols actually exist in the provided context. This pattern — generate then validate against ground truth — should be the default for every LLM-dependent output in the system.

**Explicit file lists in the prompt.** Injecting `ALLOWED FILE PATHS` into the system prompt and telling the model to use them exactly eliminated the filename hallucination problem (e.g., `src/user.ts` → `src/user-service.ts`). The model doesn't need to guess paths when you give it the truth.

**Negative controls are load-bearing tests.** The impossible-task fixture (asking for a PostgreSQL→MongoDB migration in a repo with one TypeScript file) proved the system refuses to fabricate plans. The LLM returned empty arrays, Zod rejected them, and the user got a human-readable error. This matters as much as the happy path because a stewardship product must know when to say "I can't do this."

**Risk escalation from repo signals.** The no-tests fixture now correctly escalates risk and warns the user. This is proportional governance working at the plan level: the system tells you why your confidence should be lower.

## What Broke and What We Learned

| Bug | Root Cause | How It Was Found | Fix |
|-----|-----------|-----------------|-----|
| Scanner didn't store files in `structure` | Only directories were added; the callback had no `structure[relPath] = ...` for files | Validator rejected every valid file path | Added file entries to scanner with language/extension as value |
| `src/user.ts` hallucination | Prompt didn't constrain file paths to scan results | Manual review of plan output | Explicit `ALLOWED FILE PATHS` in system prompt + post-plan fuzzy-match/reject |
| `config.LOG_LEVEL` vs `config.logLevel` | Prompt didn't demand verbatim code citations | Manual review of plan output | Anti-pattern list in prompt + citation grounding checker |
| Risk underestimation (no-tests = low) | Planner relied on LLM risk judgment without test coverage signal | Manual review of plan output | Post-plan risk escalation: no tests → minimum medium |
| Raw Zod errors shown to user | Error path didn't distinguish "empty plan" from parse failure | Negative control test | Pattern-matched error for human-readable "task doesn't match codebase" |

**Key insight:** Every bug was found by a validation layer or a test fixture, not by reading code. The process of running real tasks against the system is the best bug-finder.

## Patterns to Carry into M1

1. **Generate then validate.** Every LLM output gets a post-validation pass against deterministic ground truth. The validator is not optional.

2. **Negative controls in every milestone.** At least one fixture should test a task the system *should refuse or flag*. The impossible-task pattern should extend to: edits that break tests, edits outside scope, tasks with ambiguous intent.

3. **Prompt grounding over prompt engineering.** Don't ask the model to "be careful." Give it the exact data (file list, symbol names, test commands) and tell it to use them verbatim. Reduce the inference surface.

4. **Warnings are a product feature.** The `PlanWarning` type and validation notes in the terminal are not debugging aids. They are trust signals. Every M1 component that produces uncertain output should emit warnings the user can see.

5. **Fixtures before features.** Write the fixture and define expected behavior before implementing the feature. The fixture-driven approach caught the scanner bug on the first run.

## What M0 Did NOT Prove

- Broad repo intelligence (all fixtures were small, controlled contexts)
- Multi-file edit quality
- Execution safety (no code was changed)
- Checkpoint/rollback reliability
- Memory persistence across tasks
- Performance under real codebase scale

These are M1 and beyond.

## M0 Artifact Summary

| Component | File | Lines |
|-----------|------|-------|
| Shared types | `packages/shared/src/types.ts` | ~200 |
| Shared enums | `packages/shared/src/enums.ts` | ~50 |
| Repo scanner | `packages/engine/src/repo/scanner.ts` | ~200 |
| LLM client (Circuit AI + multi-provider) | `packages/engine/src/llm/client.ts` | ~230 |
| Planner (prompt + parser + retry) | `packages/engine/src/plan/planner.ts` | ~230 |
| Plan validator | `packages/engine/src/plan/validator.ts` | ~150 |
| Task manager | `packages/engine/src/task/task-manager.ts` | ~60 |
| CLI entry point | `packages/cli/src/index.ts` | ~55 |
| CLI run command | `packages/cli/src/commands/run.ts` | ~105 |
| Terminal output | `packages/cli/src/output/terminal.ts` | ~115 |
| Spinner | `packages/cli/src/output/spinner.ts` | ~40 |
| **Total engine + CLI** | | **~1,435** |

| Fixture | Purpose | Tests |
|---------|---------|-------|
| `failing-test-simple` | Bug fix (arithmetic operator) | 2 failing |
| `stack-trace-bug` | Null safety crash | 2 failing, 4 passing |
| `messy-ai-code` | Refactoring (nested conditionals) | 7 passing |
| `no-tests` | Feature addition, no test coverage | none |
| `impossible-task` | Negative control (ungrounded task) | none |
