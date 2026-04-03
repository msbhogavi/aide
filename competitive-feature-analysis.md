# Competitive Feature Analysis: TRAE vs Zed vs Cursor

Date: 2026-04-01

## Purpose

This document maps the complete feature sets of three major AI coding products — TRAE (ByteDance), Zed (Zed Industries), and Cursor (Anysphere) — as of April 2026. Each feature is categorized as either unique to a product or a core feature shared across multiple products. The analysis concludes with implications for Steward's positioning.

## Method

- Product pages, documentation, and public feature announcements reviewed for each product.
- Features categorized as:
  - **Unique**: only one product offers this, or the product pioneered it as a clear differentiator.
  - **Core**: table-stakes functionality present in two or more products.
- Sources cited where applicable.

## Product Overviews

### TRAE

- Built by ByteDance. Free AI-powered IDE based on a VSCode fork.
- Positioning: "Your 10x AI Engineer who can independently build software solutions for you."
- Primary differentiator: unlimited free access to premium AI models and a dual Work/Code mode that extends beyond pure coding into knowledge work.
- SOLO mode provides a fully autonomous agent that runs on desktop and web.

Sources:
- [trae.ai](https://www.trae.ai/)
- [trae.ai/solo-web](https://www.trae.ai/solo-web)
- [Trae Review 2026](https://ohaiknow.com/reviews/trae/)
- [ByteDance Launches Trae](https://traeide.com/news/1)

### Zed

- Built by Zed Industries (creators of Atom, Electron, Tree-sitter). Performance-first code editor written from scratch in Rust.
- Positioning: "Love your editor again — a minimal code editor crafted for speed and collaboration with humans and AI."
- Primary differentiators: raw speed (GPU-accelerated, multi-core), real-time multiplayer collaboration, and an open-weight edit prediction model (Zeta2).

Sources:
- [zed.dev](https://zed.dev/)
- [zed.dev/features](https://zed.dev/features)
- [zed.dev/edit-prediction](https://zed.dev/edit-prediction)
- [Zed Agentic Editing Guide](https://zed.dev/ai/agent/guide)

### Cursor

- Built by Anysphere. AI-native IDE based on a VSCode fork.
- Positioning: "Built to make you extraordinarily productive, Cursor is the best way to code with AI."
- Primary differentiators: cloud agents running autonomously in parallel, BugBot (AI PR reviewer with autofix), proprietary Tab and Composer 2 models, and multi-surface presence (desktop, CLI, web, mobile, Slack, GitHub).

Sources:
- [cursor.com](https://cursor.com/)
- [cursor.com/product](https://cursor.com/product)
- [cursor.com/product/tab](https://cursor.com/product/tab)
- [cursor.com/bugbot](https://www.cursor.com/bugbot)
- [Building a better Bugbot](https://cursor.com/blog/building-bugbot)
- [Bugbot Autofix](https://www.cursor.so/changelog/02-26-26)

---

## Feature Matrix

### 1. Editor and IDE Foundation

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Full IDE (code editing, syntax highlighting, file management) | Yes | Yes | Yes | Core |
| VSCode-based or VSCode-compatible | Yes (VSCode fork) | No (custom Rust engine) | Yes (VSCode fork) | Core |
| Rust-based GPU-accelerated native editor | No | **Yes** | No | Unique to Zed |
| Extensions and plugin marketplace | Yes (VSCode extensions) | Yes (own ecosystem) | Yes (Cursor Marketplace) | Core |
| Vim mode | Yes (via VSCode) | Yes (native Vim and Helix) | Yes (via VSCode) | Core |
| Integrated terminal | Yes | Yes (Alacritty-based) | Yes | Core |
| CLI tool | No | Yes (`zed`) | Yes (`cursor`) | Core |
| Theme support and customization | Yes | Yes | Yes | Core |
| Import VSCode config, plugins, keybindings | Yes | No | Partial | Core |

**What matters here:** Zed is the only product not based on VSCode. Its Rust engine gives it a measurable performance advantage — faster startup, lower memory, no Electron overhead. TRAE and Cursor inherit VSCode's ecosystem but also its performance characteristics.

### 2. AI Code Completion and Prediction

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| AI autocomplete and code suggestions | Yes | Yes | Yes | Core |
| Proprietary Tab model (RL-trained next-action prediction) | No | No | **Yes** | Unique to Cursor |
| Zeta2 open-weight edit prediction model | No | **Yes** | No | Unique to Zed |
| Multi-line and cross-file suggestion | Yes | Yes | Yes | Core |
| Subtle mode (hide predictions until alt-tab) | No | **Yes** | No | Unique to Zed |
| Inline AI edit (Cmd+K or equivalent) | Yes | Yes (Inline Assistant) | Yes | Core |

**What matters here:** Cursor's Tab model is proprietary and trained with reinforcement learning on real-world editing scenarios. Zed's Zeta2 is open-weight and open-data, a philosophical differentiator. Both go beyond simple autocomplete into next-action prediction. TRAE relies on third-party models without a proprietary completion model.

### 3. AI Agent and Agentic Coding

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Agentic coding (multi-step, multi-file AI execution) | Yes (Builder Mode) | Yes (Agentic Editing) | Yes (Agent / Composer 2) | Core |
| Cloud agents (run on remote VMs, parallel tasks) | No | No | **Yes** | Unique to Cursor |
| Subagents with per-task model routing | No | No | **Yes** | Unique to Cursor |
| SOLO mode (fully autonomous agent, desktop and web) | **Yes** | No | No | Unique to TRAE |
| SOLO Web (browser-based autonomous agent) | **Yes** | No | Partial (web/mobile agents) | Unique to TRAE |
| Builder Mode (full project scaffolding from natural language) | **Yes** | No | Partial (Plan mode) | Unique to TRAE |
| Background agent operation | Yes (SOLO) | Yes | Yes (Cloud agents) | Core |
| Agent follow mode (watch agent navigate in real-time) | No | **Yes** | No | Unique to Zed |
| Plan mode (clarifying questions, plan, then execute) | No | No | **Yes** | Unique to Cursor |
| Debug mode (instruments code, uses real execution data) | No | No | **Yes** | Unique to Cursor |
| Visual design editing (select element, rewrite in browser) | No | No | **Yes** | Unique to Cursor |

**What matters here:** Cursor is furthest along in agentic infrastructure — cloud agents, subagents with different models, Plan/Debug/Design modes, and parallel autonomous execution. TRAE's SOLO mode positions the agent as a fully independent worker that operates in the background on desktop and web. Zed's approach is more collaborative — you watch the agent work in real-time inside the editor. None of these products implement governed execution: plan-gated approval, proportional governance, or structured capability logging before mutation.

### 4. AI Models and Providers

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Multi-model support (choose provider) | Yes | Yes | Yes | Core |
| Unlimited free access to premium models (Claude, GPT-4o, DeepSeek) | **Yes** | No | No | Unique to TRAE |
| Bring your own API key | Yes | Yes | Yes | Core |
| Custom proprietary models (Tab, Composer 2) | No | No | **Yes** | Unique to Cursor |
| Open-weight model (Zeta2) | No | **Yes** | No | Unique to Zed |
| Local model support (Ollama) | Yes | Yes | Yes | Core |

**What matters here:** TRAE's free access to premium models is a significant adoption lever but raises questions about long-term sustainability (ByteDance subsidizes the cost). Cursor invests heavily in proprietary model training. Zed takes the open-source route with Zeta2. Each reflects a different business model bet.

### 5. Context and Codebase Understanding

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Codebase indexing and semantic search | Yes | Yes | Yes | Core |
| Secure codebase indexing (reuse teammate index) | No | No | **Yes** | Unique to Cursor |
| @-mentions (files, symbols, docs, URLs) | Yes | Yes | Yes | Core |
| Image and screenshot upload as context | Yes | Yes | Yes | Core |
| Figma screenshot to React component (native) | **Yes** | No | Via MCP | Unique to TRAE |
| Team rules and project-level AI configuration | No | No | **Yes** | Unique to Cursor |
| MCP (Model Context Protocol) support | Yes | Yes | Yes | Core |
| Rules configuration for AI agent behavior | Yes | No | Yes | Core |

**What matters here:** Cursor's secure codebase indexing (sharing an index across a team without re-indexing) and team rules are enterprise-oriented features that create stickiness. TRAE's native Figma-to-code support appeals to design-adjacent workflows. All three support MCP.

### 6. Code Review and Quality

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| BugBot (AI PR reviewer) | No | No | **Yes** | Unique to Cursor |
| BugBot Rules (custom codebase-specific review checks) | No | No | **Yes** | Unique to Cursor |
| BugBot Autofix (auto-fix via cloud agents, 35%+ merge rate) | No | No | **Yes** | Unique to Cursor |
| Diff review and unified diff editing | No | Yes (multi-buffer diff) | Yes (checkpoints diff) | Core |
| Diagnostics and linting display | Yes (via LSP) | Yes (project-wide diagnostics) | Yes | Core |

**What matters here:** BugBot is Cursor's strongest move toward the code governance space. It runs eight parallel review passes with majority voting, uses a validator model to filter false positives, and now auto-fixes issues via cloud agents. Over 35% of autofix changes are merged. This is the closest any competitor comes to the "stewardship" thesis, but it operates only at PR review time — not during the authoring and execution loop.

BugBot performance data (from Cursor's blog, January 2026):
- Resolution rate: 70-76% (up from 52% at launch)
- Average bugs flagged per run: 0.7 (up from 0.4)
- Resolved bugs per PR: approximately 0.5 (up from 0.2)

### 7. Collaboration

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Real-time multiplayer editing (Google Docs-style) | No | **Yes** | No | Unique to Zed |
| Built-in screen sharing | No | **Yes** | No | Unique to Zed |
| Follow collaborator (see their cursor and navigation live) | No | **Yes** | No | Unique to Zed |
| Contact list and call system | No | **Yes** | No | Unique to Zed |
| Shared notes (collaborative text editing) | No | **Yes** | No | Unique to Zed |
| Slack integration (start agents from Slack) | No | No | **Yes** | Unique to Cursor |
| GitHub PR integration (BugBot reviews PRs) | No | No | **Yes** | Unique to Cursor |

**What matters here:** Zed dominates real-time collaboration — it is the only product with native multiplayer editing, screen sharing, and follow mode. Cursor takes a different approach: multi-surface presence through integrations (Slack, GitHub, Linear, JetBrains) rather than in-editor collaboration. TRAE has no notable collaboration features.

### 8. Git and Version Control

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Git integration (stage, commit, push, diff) | Yes | Yes (native Git UI) | Yes | Core |
| AI-assisted commit messages | Yes | No | Yes | Core |
| Checkpoints and snapshot rollback | No | No | **Yes** | Unique to Cursor |
| Native Git UI (staging, pushing, pulling in-editor) | No | **Yes** | Via terminal | Unique to Zed |

**What matters here:** Cursor's checkpoint system is the closest any product comes to Steward's checkpoint and rollback model. However, Cursor's checkpoints are lightweight snapshots without structured rationale, proportional governance, or plan-gated approval. Zed has the best native git experience as a dedicated in-editor UI.

### 9. Navigation and Code Intelligence

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Language Server Protocol (LSP) support | Yes | Yes | Yes | Core |
| Go-to-definition and find references | Yes | Yes | Yes | Core |
| Multi-buffer editing (editable excerpts from multiple files) | No | **Yes** | No | Unique to Zed |
| Outline view (syntax-tree-based navigation) | Yes | Yes (enhanced with contextual search) | Yes | Core |
| Project-wide search | Yes | Yes (results in multi-buffer) | Yes | Core |
| Rename refactoring | Yes | Yes | Yes | Core |
| Breadcrumb navigation with syntax node context | No | **Yes** | No | Unique to Zed |

**What matters here:** Zed's multi-buffer is a genuinely novel editing concept — you can view and edit excerpts from multiple files in a single editable surface, with multi-cursor support spanning files. No other product has this.

### 10. Execution and DevOps

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Terminal command execution from agent | Yes | Yes | Yes | Core |
| Sandboxed command execution (default) | No | No | **Yes** | Unique to Cursor |
| Agent-delegated testing, linting, documentation | Yes | No | Yes | Core |
| Built-in debugger (DAP-based) | No | **Yes** | No | Unique to Zed |
| Built-in REPL (Jupyter kernels) | No | **Yes** | No | Unique to Zed |
| Remote development (local UI, remote server) | No | **Yes** | No | Unique to Zed |
| Dev Containers support | No | Yes | Yes | Core |

**What matters here:** Zed's native debugger (via Debug Adapter Protocol) and REPL are powerful developer experience features that neither competitor offers natively. Cursor's sandboxed execution is a meaningful safety feature — commands run in a restricted environment by default. Remote development is a Zed exclusive.

### 11. Multi-Surface and Platform

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Desktop app | Yes | Yes | Yes | Core |
| Web app (browser-based agent) | Yes (SOLO Web) | No | Yes (cursor.com/agent) | Core |
| Mobile agent | No | No | **Yes** | Unique to Cursor |
| macOS support | Yes | Yes | Yes | Core |
| Windows support | Yes | Yes | Yes | Core |
| Linux support | No | Yes | Yes | Core |
| Multi-device workspace sync | Yes | No | Yes (Cloud) | Core |

**What matters here:** Cursor has the broadest surface coverage — desktop, web, mobile, CLI, plus Slack and GitHub integrations. TRAE's SOLO Web provides a browser-based autonomous agent experience. Zed is desktop-only but supports all three major operating systems.

### 12. Non-Code and Knowledge Work

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Multi-format file understanding (.docx, .csv, .pptx, .py) | **Yes** | No | No | Unique to TRAE |
| Research paper analysis and literature reviews | **Yes** | No | No | Unique to TRAE |
| Presentation generation | **Yes** | No | No | Unique to TRAE |
| Data analysis and trend mining | **Yes** | No | No | Unique to TRAE |
| Multiple delivery formats (not just code) | **Yes** | No | No | Unique to TRAE |
| Dual-mode intelligence (Work Mode and Code Mode) | **Yes** | No | No | Unique to TRAE |

**What matters here:** TRAE is the only product that extends beyond coding into general knowledge work. SOLO's Work Mode can analyze research papers, generate presentations, mine data, and produce structured output in multiple formats. This is a fundamentally different positioning — TRAE is betting that the "AI engineer" expands into "AI knowledge worker." Neither Zed nor Cursor attempts this.

### 13. Enterprise and Pricing

| Feature | TRAE | Zed | Cursor | Category |
|---|---|---|---|---|
| Free tier | Yes (generous, unlimited premium models) | Yes (free for personal use) | Yes (limited) | Core |
| Enterprise plan | No (not yet) | Yes | Yes | Core |
| SOC 2 Certified | No | No | **Yes** | Unique to Cursor |
| Self-hosted cloud agents | No | No | **Yes** | Unique to Cursor |
| Automations (recurring agent tasks) | No | No | **Yes** | Unique to Cursor |
| Education program (free Pro for students) | No | Yes | Yes | Core |

**What matters here:** Cursor is the only product with SOC 2 certification and self-hosted cloud agent deployment, both critical for enterprise procurement. TRAE's unlimited free tier is a strong adoption lever but without enterprise controls. Cursor's Automations feature (recurring background tasks) opens a new category of always-on agent work.

---

## Unique Differentiator Summary

### TRAE — Unique Strengths

1. **Unlimited free access to premium AI models.** No other product offers Claude 3.7 Sonnet, GPT-4o, DeepSeek R1, and Gemini 2.5 Pro at zero cost. This is ByteDance subsidizing adoption.
2. **SOLO mode.** A fully autonomous agent that works independently on desktop and in the browser, breaking down tasks, calling tools, and delivering finished output.
3. **Beyond-code work.** Research paper analysis, presentation generation, data mining, multi-format file understanding. TRAE is the only product positioning the AI coding tool as a general knowledge worker.
4. **Dual Work/Code modes.** A single product serving both coding and non-coding professional tasks.
5. **Native Figma-to-React generation.** Upload a Figma screenshot, receive working React components directly, without MCP configuration.

### Zed — Unique Strengths

1. **Rust-based GPU-accelerated performance.** Written from scratch in Rust to leverage multiple CPU cores and GPU. Measurably faster than any VSCode-based competitor for editing, startup, and UI responsiveness.
2. **Real-time multiplayer collaboration.** Google Docs-style co-editing, screen sharing, follow mode, contact list, and shared notes. The only product with native collaboration.
3. **Zeta2 open-weight edit prediction model.** Open-source, trained on open data, with a privacy-first design. A philosophical differentiator from proprietary model approaches.
4. **Multi-buffer editing.** Unique concept: editable excerpts from multiple files composed in a single surface with multi-cursor support across files.
5. **Built-in debugger (DAP) and REPL (Jupyter).** Native debugging and interactive code execution without extensions.
6. **Remote development.** Local UI connected to a remote server for the actual codebase.
7. **Native Git UI.** Full staging, committing, pushing, pulling, and diff viewing built into the editor.

### Cursor — Unique Strengths

1. **Cloud agents.** Autonomous agents running on remote VMs that build, test, and demo features in parallel. Multiple tasks run simultaneously while the developer reviews results.
2. **BugBot.** AI-powered PR reviewer with eight parallel review passes, majority voting, custom rules, and autofix capability. Over 35% of autofix changes are merged. The closest any product comes to code governance.
3. **Proprietary Tab model.** RL-trained next-action predictor (not just autocomplete) purpose-built for Cursor.
4. **Composer 2.** Custom research model for agentic coding tasks.
5. **Structured agent modes: Plan, Debug, Design.** Plan mode asks clarifying questions and builds an execution plan. Debug mode instruments code and uses real execution data. Design mode allows visual element selection and rewriting.
6. **Checkpoints with rollback.** Git-based snapshot history for agent work, allowing developers to return to any previous state.
7. **Multi-surface presence.** Desktop, CLI, web, mobile, Slack, GitHub, Linear, JetBrains. One agent accessible from every surface.
8. **Self-hosted cloud agents and SOC 2 certification.** Enterprise-grade security and deployment flexibility.
9. **Automations.** Recurring background agent tasks that run without manual initiation.

---

## Competitive Landscape Visualization

```
                           AUTONOMY
                              ▲
                              │
                    TRAE      │      Cursor
                   (SOLO,     │    (Cloud agents,
                    free      │     Composer 2,
                    models)   │     BugBot, Plan mode)
                              │
           ◄──────────────────┼──────────────────────►
         COLLABORATION        │              GOVERNANCE
                              │
                    Zed       │
                  (Multiplayer,│      ??? Steward ???
                   Zeta2,     │    (Governed execution,
                   performance)│     checkpoints, rollback,
                              │     rationale, provenance)
                              │
                              ▼
                          CONTROL
```

---

## Implications for Steward

### What none of them do

1. **Plan-gated approval before mutation.** No product requires explicit human approval of a bounded plan before changing any code. Cursor's Plan mode is the closest — it asks clarifying questions and builds a plan — but execution is not gated on user approval of that plan.

2. **Proportional governance.** No product scales its governance ceremony to task risk. Small changes and large cross-module changes receive the same level of autonomy and the same review surface.

3. **Structured rationale tied to actual edits.** No product generates per-change rationale that references the actual diff and is stored as an inspectable artifact. Cursor's BugBot produces review comments, but these are post-hoc observations on a PR, not authoring-time rationale.

4. **Capability logging as a product feature.** No product makes its internal actions (file reads, searches, LLM calls, command executions) visible to the user as a structured log tied to a task. Cursor shows some agent activity, but not as a governed, queryable audit trail.

5. **Deterministic-first cost routing visible to the user.** No product exposes the distinction between cheap deterministic operations and expensive LLM calls as a user-facing concept. This directly addresses the market pain around cost opacity and token anxiety documented in the market pain map.

6. **Persistent repo memory that compounds across tasks.** Cursor has codebase indexing. All three have some form of context retrieval. None has a persistent, editable, confidence-scored repo profile that improves task planning over time.

7. **Honest failure reporting.** No product has a systematic approach to communicating when it cannot solve a task, lacks confidence, or encounters an ambiguous situation. This is the negative-control gap that Steward's eval suite tests with the impossible-task fixture.

### Where Cursor is closest and where the gap remains

Cursor is the nearest competitor to Steward's thesis. Its features that overlap:

| Cursor Feature | Steward Equivalent | Gap |
|---|---|---|
| Checkpoints with rollback | Checkpoint system with git commits | Cursor checkpoints lack rationale, are not tied to a plan, and have no proportional governance |
| Plan mode | Plan proposal and approval | Cursor does not gate execution on plan approval — it is a suggestion, not a governance boundary |
| BugBot | Not in V1 scope | BugBot operates post-authoring at PR review time, not during the execution loop |
| Cloud agents | Not in V1 scope | Steward is local-first, single-task by design |
| Subagents with model routing | Model/Tool Router | Cursor routes models per subtask but does not expose deterministic-vs-LLM routing to the user |

The fundamental difference: Cursor optimizes for developer productivity and autonomy. Steward optimizes for developer ownership and trust. These are not the same goal, even when they share some mechanisms.

### Strategic positioning

The clearest anti-competitive positioning for Steward based on this analysis:

**Cursor:** "We make you extraordinarily productive."
**Steward:** "We make your AI-generated code genuinely yours."

Cursor can plausibly claim productivity, speed, and autonomy. Cursor cannot credibly claim that every change has provenance, that governance scales with risk, that failure is reported honestly, or that the developer retains genuine ownership of the system being built. That is Steward's territory.

---

## Related Documents

- [Founder memo](founder-memo.md): Thesis, wedge, moat, risks.
- [AI IDE market pain map](ai-ide-market-pain-map.md): Developer pain points from social media validation.
- [AI-generated code risks](ai-generated-code-enterprise-startup-risks.md): Failure modes across market segments.
- [Startup vs enterprise wedge decision](startup-vs-enterprise-wedge-decision.md): Go-to-market reasoning.
- [V1 product spec](v1-product-spec.md): Product spec for the first trustworthy loop.
- [Strategy transcript](ai-ide-strategy-transcript.md): Mental model analysis and thesis development.
