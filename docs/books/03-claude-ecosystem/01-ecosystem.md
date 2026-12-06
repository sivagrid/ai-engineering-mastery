# Claude Overview

Claude is Anthropic's family of large language models, and the set of products built on them. As an engineer you
will meet Claude in four forms:

```mermaid
flowchart TB
  M[Claude models<br/>Fable · Opus · Sonnet · Haiku]
  M --> APPS[Claude apps<br/>claude.ai web · desktop · mobile]
  M --> CODE[Claude Code<br/>CLI · IDE extensions · desktop · web]
  M --> API[Claude Developer Platform<br/>Messages API · SDKs · Console]
  M --> CLOUD[Cloud platforms<br/>Amazon Bedrock · Google Cloud Vertex AI · Microsoft Foundry]
  API --> AGENTS[Agent building blocks<br/>tool use · MCP connector · Agent SDK · Managed Agents]
```

| Surface | Who uses it | Typical use |
|---|---|---|
| **claude.ai / apps** | Everyone | Chat, writing, analysis, research, artifacts, projects |
| **Claude Code** | Developers | Agentic coding in your repo and terminal (Book 04) |
| **Claude API** | Developers building products | Embedding Claude in your own applications (this book) |
| **Cloud platforms** | Enterprises standardised on a cloud | Same models with cloud-native billing, IAM and data residency |

> **Facts in this book were verified on 2026-12-06** against official documentation (see
> `docs/references/claude-verified-facts.md`). Model names, prices and features change frequently. Re-check the linked
> docs before relying on specifics.

## Anthropic's approach in one paragraph

Anthropic is an AI safety company. Its models are trained with techniques such as Constitutional AI and extensive
evaluation for helpfulness, honesty and harmlessness. For engineers, this shows up as models that follow instructions
precisely, can decline harmful requests (the API reports this as `stop_reason: "refusal"`), and come with detailed
documentation of behaviour and limits.

# Claude.ai on the Web

The claude.ai app is the fastest way to prototype prompts and workflows before you write code.

## Core features engineers should know

| Feature | What it does | Engineering use |
|---|---|---|
| **Chats** | Conversations with a chosen model | Prompt prototyping; compare models side by side |
| **Projects** | A workspace with shared instructions and a knowledge base of uploaded files | Team-specific assistants (e.g. "API style guide reviewer") |
| **Artifacts** | Substantial outputs (code, documents, diagrams, small web apps) rendered beside the chat | Prototype UIs, Mermaid diagrams, single-file tools |
| **File analysis** | Upload PDFs, images, CSVs, code | Quick analysis of logs, specs, screenshots |
| **Research / web search** | Searches and cites sources | Technology comparisons with references |
| **Connectors** | Integrations with external tools and data (built on MCP, Book 08) | Pull context from tools such as issue trackers or drives |
| **Skills** | Packaged instructions and resources Claude loads when relevant (Book 10) | Repeatable house-style documents and workflows |

Available features and limits depend on your plan (Free, Pro, Max, Team, Enterprise). Check
https://claude.com/pricing for current plans.

## Prompt prototyping workflow

1. Draft the system prompt as **Project instructions**.
2. Upload representative documents to the project knowledge.
3. Run ten real inputs, note failures, refine the instructions.
4. Move the prompt into code (project 02 style), keeping the same structure, and turn the ten inputs into an eval set.

# Claude Desktop

Claude Desktop (Windows and macOS) offers the claude.ai experience as a native app, plus capabilities that need
local access:

- **Local MCP servers:** connect Claude to tools and data on your machine, such as a filesystem, databases or
  internal APIs, via the Model Context Protocol (Book 08).
- **Desktop extensions** (`.mcpb` bundles) install packaged MCP servers with one click.
- **Claude Code inside the desktop app:** the "Code" experience runs agentic coding sessions against local folders
  (Book 04).

## Configuring a local MCP server

Claude Desktop reads `claude_desktop_config.json`:

| OS | Path |
|---|---|
| Windows | `%APPDATA%\Claude\claude_desktop_config.json` |
| macOS | `~/Library/Application Support/Claude/claude_desktop_config.json` |

```json
{
  "mcpServers": {
    "knowledge-base": {
      "command": "node",
      "args": ["C:/Siva/Pract/ai-engineering-mastery/11-mcp-servers/dist/stdio.js"],
      "env": { "KB_DIR": "C:/Siva/Pract/ai-engineering-mastery/11-mcp-servers/data" }
    }
  }
}
```

Restart the app after editing. Project 11 builds this server; `claude-toolkit/03-claude-desktop-configuration.md` has
more configurations and troubleshooting tips.

> **Security.** A local MCP server runs with your user's permissions. Install only servers you trust, scope them to
> the directories they need, and keep secrets in environment variables, never in the config you share.

# Models and Model Selection

## The current lineup (cached 2026-11, verified 2026-12-06)

| Model | API ID | Context | Input $/MTok | Output $/MTok | Positioning |
|---|---|---|---|---|---|
| Claude Fable 5.2 | `claude-fable-5-2` | 1M | 8.00 | 40.00 | Most capable widely released model; hardest reasoning and long-horizon agentic work |
| Claude Opus 5.5 | `claude-opus-5-5` | 1M | 4.00 | 20.00 | Default flagship: complex coding, agents, analysis |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | 1M | 2.00 | 10.00 | Speed + capability for everyday coding, agents, enterprise work |
| Claude Haiku 5.5 | `claude-haiku-5-5` | 1M | 0.10* | 0.50* | Fastest/cheapest: high-volume classification, extraction, sub-agents |

\* Haiku 5.5 prices apply to prompts up to 100K tokens. Older models (e.g. `claude-haiku-4-5`, `claude-opus-4-8`)
remain available. Use model IDs exactly as published: **no date suffixes**.

Query live capabilities with the Models API: `client.models.list()` / `client.models.retrieve("claude-opus-5-5")`
returns `max_input_tokens`, `max_tokens` and `capabilities`.

## Choosing a model: a decision guide

```mermaid
flowchart TD
  S[New workload] --> Q1{High volume, simple task?<br/>classify / extract / route}
  Q1 -- yes --> H[Haiku 5.5<br/>low effort]
  Q1 -- no --> Q2{Latency-sensitive interactive<br/>coding or chat?}
  Q2 -- yes --> SO[Sonnet 5.5<br/>medium effort]
  Q2 -- no --> Q3{Complex reasoning, agents,<br/>large codebases?}
  Q3 -- yes --> O[Opus 5.5<br/>medium-high effort]
  Q3 -- no --> SO
  O --> Q4{Still failing on the<br/>hardest problems?}
  Q4 -- yes --> F[Fable 5.2<br/>measure cost per completed task]
```

Rules of thumb:

1. **Start with the default** (Opus 5.5), get it working, then measure.
2. **Tune effort before switching models.** A capable model at low effort often beats a smaller model at high effort,
   and keeps a single prompt cache.
3. **Judge cost per completed task, not per request.** A cheaper model that needs retries or more turns isn't cheaper.
4. **Mix models by role:** Opus/Fable for planning and review, Haiku for bulk extraction or sub-agent reading.
5. **Run your eval set on each candidate** (project 02's harness) before you decide.

## Effort and thinking

Current models use **adaptive thinking**: the model decides when and how much to reason. You set the trade-off with
`output_config.effort`: `low`, `medium`, `high`, `xhigh` or `max`.

| Effort | Use for |
|---|---|
| `low` | Chat, classification, simple extraction, sub-agents |
| `medium` | Default on Opus 5.5 and Haiku 5.5; general work |
| `high` | Intelligence-sensitive tasks; long agentic runs |
| `xhigh` | Hard coding/agentic tasks where measured gains justify it |
| `max` | Ceiling measurement; correctness over cost |

Verified behaviour (2026-12-06): on Opus 5.5 thinking cannot be disabled, and `thinking: {type: "disabled"}` or a
`budget_tokens` budget returns HTTP 400. Effort is the only control. Older guides that use
`thinking: {type: "enabled", budget_tokens: N}` apply only to older models.

## Key takeaways

- One model family powers apps, Claude Code, the API and cloud platforms.
- Pick by workload: Haiku for volume, Sonnet for interactive speed, Opus as the default, Fable for the hardest work.
- Tune `effort` first; measure cost per completed task with your own evals.
