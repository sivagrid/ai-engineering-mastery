# Capstone 2 · AI Software Engineering Assistant

> Builds on projects 03, 04, 11, 12, 13 and 14; theory in Books 04, 08, 09 and 10.

## Problem statement

Code review is slow and inconsistent. Obvious bugs (SQL injection, swallowed errors, floating promises) slip
through, tests lag behind code, and documentation rots. This assistant combines **deterministic static analysis**
(TypeScript compiler API) with **Claude** for judgement. It's available as a REST API, a CLI/CI gate, and an **MCP
server** that Claude Code uses through project skills.

## Features

| Capability | Implementation |
|---|---|
| Repository analysis | TS compiler API: files, functions (params, return types, JSDoc, async), classes, exports, imports graph, TODOs, cyclomatic complexity |
| Code understanding | `explain`: AST facts (offline) or Claude explanation (live) |
| Bug detection | 9 AST rules: SQL injection, hard-coded secrets, eval, empty catch, floating promises, sync I/O in async, explicit `any`, loose equality, `console.log` |
| AI code review | Whole files or **unified diffs** (only changed lines); static findings + Claude structured review (`messages.parse` + Zod); Markdown report + verdict; CLI exit code for CI |
| Test generation | Vitest scaffold from signatures (runnable smoke tests for pure functions, edge-case todos, branch-coverage todos); Claude fills in real tests in live mode |
| Documentation generation | Markdown API reference (signatures, JSDoc, complexity) + Mermaid module graph |
| MCP integration | `code-assistant` server: 6 read-only tools + `repo://summary` resource; `.mcp.json` for Claude Code |
| Specialised skills | `.claude/skills/assistant-review` (pre-PR review), `explain-module`; `.claude/agents/code-reviewer` |
| Safety | All paths confined to `REPO_ROOT`; MCP tools read-only; files are never written by the assistant |

## Architecture

```mermaid
flowchart TB
  subgraph Surfaces
    CLI[CLI / CI gate]
    API[NestJS REST API]
    MCP[MCP server stdio]
  end
  CC[Claude Code<br/>skills: assistant-review, explain-module] -->|mcp__code-assistant__*| MCP
  CLI & API & MCP --> FA[CodeAssistant facade<br/>path guard: REPO_ROOT]
  FA --> AN[analysis/repo.ts<br/>TS compiler API]
  FA --> BUG[analysis/bugs.ts<br/>9 AST rules]
  FA --> DIFF[review/diff.ts<br/>changed lines]
  FA --> GEN[generate/<br/>tests · docs]
  FA --> CM{{CodeModel}}
  CM --> T[TemplateCodeModel<br/>offline]
  CM --> CL[ClaudeCodeModel<br/>structured review · explain · tests]
```

## Technology stack

`typescript` (compiler API), `@modelcontextprotocol/sdk` 1.32, `@anthropic-ai/sdk` (structured outputs), NestJS 12,
Zod 4, Vitest.

## Folder structure

```
ai-code-reviewer/
├── sample-repo/                 # intentionally buggy TS code + changes.diff (demo target)
├── src/analysis/repo.ts · bugs.ts
├── src/review/diff.ts
├── src/generate/generators.ts
├── src/llm/code-model.ts        # Template + Claude models
├── src/assistant.ts             # facade used by every surface
├── src/mcp/server.ts · stdio.ts
├── src/api.module.ts · main.ts · cli.ts
├── .mcp.json                    # registers the MCP server for Claude Code (project scope)
├── .claude/skills/              # assistant-review, explain-module
├── .claude/agents/code-reviewer.md
└── test/                        # 16 tests (analysis, rules, diff review, generation, MCP, e2e)
```

## Environment configuration

| Variable | Default | Notes |
|---|---|---|
| `REPO_ROOT` | `./sample-repo` | Only files under this directory are read |
| `LLM_PROVIDER` | `mock` | `anthropic` for Claude review/explain/tests |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | — / `claude-opus-5-5` | live mode |
| `PORT` | `3102` | REST API |

## Installation & running

```bash
npm install
npm test
npm run cli -- analyze
npm run cli -- bugs src/orders.ts
npm run cli -- review --diff sample-repo/changes.diff     # exit code 1 => "Request changes"
npm run cli -- tests src/orders.ts
npm run cli -- docs
npm start                                                  # REST API on :3102
REPO_ROOT=/path/to/your/repo npm run cli -- analyze        # analyse your own code
```

### With Claude Code

```bash
cd capstone-projects/ai-code-reviewer
claude                     # approve the project MCP server from .mcp.json when prompted
> /assistant-review        # pre-PR review of the current git diff using the MCP tools
> /explain-module src/orders.ts
```

## Example output (diff review)

```
## AI code review — **Request changes**

- src/orders.ts: 2 finding(s), 1 blocker(s). Verdict: Request changes.

| Severity | Location | Rule | Problem | Suggestion | Source |
|---|---|---|---|---|---|
| blocker | `src/orders.ts:15` | sql-injection | SQL built by string concatenation/interpolation — SQL injection risk | Use parameterised queries: db.query('... WHERE customer = $1', [customer]) | static |
| minor | `src/orders.ts:28` | console-log | console.log in production code (may leak PII, unstructured) | Use the structured logger with redaction | static |
```

## Example REST requests

```bash
curl -s localhost:3102/analyze | jq .totals
curl -s -X POST localhost:3102/review -H "content-type: application/json" -d '{"files":["src/orders.ts"]}' | jq .verdict
curl -s -X POST localhost:3102/tests  -H "content-type: application/json" -d '{"file":"src/users.ts"}' | jq -r .content
```

## Key design decisions

- **Static first, LLM second:** deterministic rules catch known patterns cheaply and reproducibly, and Claude focuses on
  logic and design issues it is told the rules didn't already report. This reduces duplicates and cost.
- **One facade, three surfaces:** REST, CLI and MCP share `CodeAssistant`, so behaviour is identical everywhere and tested once.
- **Diff-aware review:** in PRs, only changed lines are reviewed. Reviewers stay focused and the CI gate is fair.
- **Read-only by design:** the assistant proposes tests and docs but never writes files. Claude Code (with your
  permissions) decides what to apply.
- **Structured outputs** for Claude reviews (`messages.parse` + Zod) make LLM findings machine-readable.

## Troubleshooting

| Problem | Fix |
|---|---|
| `REPO_ROOT not found` | Set an absolute path |
| `Path escapes the repository root` | Paths must be relative to `REPO_ROOT` |
| MCP server not visible in Claude Code | Approve the project server; check `claude mcp list` and `/mcp` |
| Line numbers in diff review look off | The diff must be against the current file contents (`git diff`, not an old patch) |

## Exercises

1. Add a rule for **missing `await`** on calls to methods returning `Promise` using the type checker (`ts.createProgram` + `getTypeChecker`).
2. Add a GitHub Actions job running `npm run cli -- review --diff pr.diff` and posting the Markdown as a PR comment.
3. Add a `suggest_fix` MCP tool that returns a patch (unified diff) for a finding, and a skill that applies it after confirmation.
4. Run live mode on `sample-repo` and compare Claude's findings with the static rules: which did it add, which did it miss?
5. Extend `generateTestScaffold` with property-based cases (fast-check) for numeric functions.
