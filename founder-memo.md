# Founder Memo

Date: 2026-04-01

## Thesis

We believe AI will make software teams faster at producing code, but also worse at owning it unless a new stewardship layer emerges. As agents take on more implementation work, the bottleneck shifts from typing to governance: understanding what changed, why it changed, whether it is safe, and how future humans will maintain it. The winning product will not be the one that generates the most code, but the one that lets teams ship faster without accumulating unauthored, unreviewable systems.

## Wedge

The fastest way to ship production software without creating code nobody understands.

The first user is a senior engineer, technical founder, or small product-team lead who already uses AI, already moves quickly, and already feels the pain of unclear diffs, brittle changes, and lost context. We are not building for junior learning, enterprise procurement, or pure vibe coding.

## V1 Scope

A single workflow: a user gives the system a concrete software task such as a failing test, stack trace, bug report, or messy AI-generated diff, and the product drives it to a reviewable PR.

The loop:

1. Understand the task.
2. Inspect the repo.
3. Propose a plan.
4. Execute bounded changes.
5. Verify with deterministic checks.
6. Summarize rationale.
7. Present checkpoints the human can inspect, accept, or roll back.

"Done" in v1 means the result is not just working, but reviewable: every change has provenance, rationale, and a clean ownership handoff.

## Primary Surface

Task-runner first, editor-connected second.

A standalone desktop app with a repo-aware session view, checkpoint timeline, plan review, and PR handoff, plus editor hooks where useful.

Rationale: if you make it editor-first, you risk collapsing back into "another AI coding pane." The center of gravity should be the task and its governance, not the text cursor.

## Non-Goals (V1)

- Full autonomous backlog management.
- Enterprise admin workflows.
- Broad PM collaboration surfaces.
- A general-purpose AI IDE.
- Maximum autonomous code generation as a goal in itself.

Speed matters, but only inside the constraint that the output remains inspectable and maintainable.

## Moat

The combination of three compounding assets:

1. **Persistent repo memory.** The system gets cheaper, faster, and more accurate as it builds grounded understanding of a codebase over time.

2. **Orchestration quality.** Planning, deterministic tool use, bounded execution, and structured state are harder to replicate than chat UX.

3. **Stewardship interaction design.** Checkpoints, rollback, provenance, and rationale are easy to describe but hard to make trustworthy in daily use.

Any one of these can be copied in part. Together they form a sticky system.

## Risks

1. **The product may feel slower than "just ask Cursor"** especially for small tasks. Mitigation: win on high-consequence tasks where trust matters.

2. **The workflow may feel too heavy.** Mitigation: make checkpoints lightweight and proportional to task risk.

3. **Incumbents may copy surface features.** Mitigation: deepen memory, orchestration, and stewardship UX until the product improves with repo history in ways a generic assistant cannot.

## Strategic Context Documents

- [Strategy transcript](ai-ide-strategy-transcript.md): Mental model analysis, persona research, and thesis development.
- [Market pain map](ai-ide-market-pain-map.md): Developer pain points from social media validation.
- [Enterprise and startup risks](ai-generated-code-enterprise-startup-risks.md): AI-generated code failure modes across market segments.
- [Wedge decision](startup-vs-enterprise-wedge-decision.md): Startup-first go-to-market with enterprise architecture underneath.
