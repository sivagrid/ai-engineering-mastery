# 11 · MCP Servers — An Engineering Knowledge Base for Claude

> Companion to **Book 08: MCP — Model Context Protocol**. Verified with `@modelcontextprotocol/sdk` 1.32.x
> (protocol version `2025-11-25`) on 2026-12-06.

## Problem statement

You want Claude Code, Claude Desktop (or any MCP host) to search your team's handbook, read documents and file
follow-up tickets, without writing a plugin for each AI tool. The **Model Context Protocol** standardises this: build
one server and every MCP-capable host can use it. This project implements a complete MCP server with **tools**,
**resources** and **prompts**, served over **stdio** (local) and **Streamable HTTP** (remote), and tested with real
MCP clients.

## Learning objectives

1. Explain MCP's architecture (host → client → server) and its three server primitives.
2. Register tools with Zod input/output schemas and annotations (`readOnlyHint`, `destructiveHint`, …).
3. Expose static and templated resources (`kb://index`, `kb://docs/{id}`) and prompts with arguments.
4. Run the same server over stdio and Streamable HTTP (stateless mode, bearer token).
5. Test servers deterministically with `InMemoryTransport` and an HTTP client.
6. Configure the server in Claude Code (`.mcp.json` / `claude mcp add`) and Claude Desktop.
7. Apply MCP security basics: input validation, least privilege, no stdout logging, local binding.

## Architecture

```mermaid
flowchart LR
  subgraph Hosts
    CC[Claude Code]
    CD[Claude Desktop]
    IN[MCP Inspector]
    TC[Tests / demo client]
  end
  CC -->|stdio| S1[stdio.ts]
  CD -->|stdio| S1
  IN -->|stdio| S1
  TC -->|InMemoryTransport| SRV
  TC -->|Streamable HTTP + Bearer| S2[http.ts<br/>Express /mcp]
  S1 --> SRV[createKbServer - McpServer]
  S2 --> SRV
  SRV --> T[Tools: search_docs · get_document · create_ticket]
  SRV --> R[Resources: kb://index · kb://docs/id]
  SRV --> P[Prompts: answer_with_citations · incident_summary]
  T & R & P --> KB[(KnowledgeBase<br/>data/kb/*.md + tickets)]
```

## Technology stack

`@modelcontextprotocol/sdk` 1.32 (McpServer, ResourceTemplate, StdioServerTransport, StreamableHTTPServerTransport,
Client, InMemoryTransport), Express 5, Zod 4, Vitest, tsx.

## Folder structure

```
11-mcp-servers/
├── configs/claude-code.mcp.json      # project-scope config for Claude Code
├── configs/claude_desktop_config.json# Claude Desktop example
├── data/kb/*.md                      # 6 handbook documents
├── src/kb.ts                         # store + search + ticket creation (validated ids)
├── src/server.ts                     # createKbServer(): tools, resources, prompts
├── src/stdio.ts                      # stdio entry point (logs to stderr only)
├── src/http.ts                       # Streamable HTTP entry point (stateless, bearer token)
├── src/demo-client.ts                # spawns the stdio server and exercises it
└── test/mcp.test.ts                  # 12 tests (in-memory + HTTP)
```

## Environment configuration

| Variable | Default | Notes |
|---|---|---|
| `KB_DIR` | `./data/kb` | Folder of Markdown files |
| `PORT` | `3011` | HTTP server port (binds 127.0.0.1) |
| `MCP_HTTP_TOKEN` | — | If set, HTTP requests need `Authorization: Bearer <token>` |

## Installation & running

```bash
npm install
npm test
npm run client          # demo client over stdio
npm run start:http      # http://127.0.0.1:3011/mcp
npm run inspector       # official MCP Inspector UI against the stdio server (downloads the inspector)
npm run build           # compile to dist/ for Claude Desktop
```

### Use it from Claude Code

From the repository root:

```bash
claude mcp add --scope project engineering-kb -- npx tsx 11-mcp-servers/src/stdio.ts
# or copy configs/claude-code.mcp.json to the repo root as .mcp.json
claude mcp list
```

Then, in a session: *"Using the engineering-kb server, how long does a rollback take? Cite the source."* Check
`/mcp` for status.

### Use it from Claude Desktop

Run `npm run build`, then merge `configs/claude_desktop_config.json` (fix the paths) into
`%APPDATA%\Claude\claude_desktop_config.json` (Windows) or
`~/Library/Application Support/Claude/claude_desktop_config.json` (macOS), and restart Claude Desktop.

## Example output (`npm run client`)

```
Tools: [ 'search_docs', 'get_document', 'create_ticket' ]
Resources: [ 'kb://index', 'kb://docs/api-guidelines', ... ]
Prompts: [ 'answer_with_citations', 'incident_summary' ]

search_docs ->
[1] Deployment Guide (kb://docs/deployment-guide) — To roll back, run the `rollback` job in the pipeline and select the previous build number.
[2] Database Operations (kb://docs/database-operations) — Long-running analytics queries must run on the read replica, never on the primary.
```

## Example JSON-RPC exchange

```json
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"smoke","version":"0"}}}
← {"result":{"protocolVersion":"2025-11-25","capabilities":{"tools":{"listChanged":true},"resources":{"listChanged":true},"prompts":{"listChanged":true}},"serverInfo":{"name":"engineering-kb","version":"1.0.0"}},"jsonrpc":"2.0","id":1}
→ {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search_docs","arguments":{"query":"rotate leaked secrets"}}}
← {"result":{"content":[{"type":"text","text":"[1] Security Policy (kb://docs/security-policy) — Leaked secrets must be rotated within one hour ..."}],"structuredContent":{"hits":[...]}},"jsonrpc":"2.0","id":2}
```

## Key design decisions

- **One `createKbServer()` factory, many transports:** transport choice is deployment, not business logic.
- **Stateless Streamable HTTP:** a new server and transport per request is the simplest scalable mode (no session
  affinity). GET/DELETE return 405, as stateless servers have no server-initiated stream.
- **Tool errors as results (`isError: true`)**, not exceptions, so the model can read the message and recover
  ("use search_docs to find valid ids").
- **Structured content + text:** `search_docs` returns human-readable text and machine-readable `structuredContent`
  matching its `outputSchema`.
- **Annotations** tell hosts that `search_docs` is read-only and `create_ticket` has side effects. Hosts may use this
  for approval UX. Annotations are hints, not security controls.
- **Security:** ids validated against a strict pattern (no path traversal), stdout reserved for protocol, HTTP bound
  to 127.0.0.1 with an optional token. Production remote servers need OAuth 2.1 per the MCP authorization spec.

## Troubleshooting

| Problem | Fix |
|---|---|
| Host shows the server as failed | Run the command by hand; check `KB_DIR`; look at host logs (`/mcp` in Claude Code) |
| Garbled protocol / JSON parse errors | Something printed to **stdout**. Log to stderr only |
| Claude Desktop can't find `tsx` | Use the built `dist/stdio.js` with `node`, and absolute paths |
| HTTP 406 / 400 | Clients must send `Accept: application/json, text/event-stream` (SDK clients do) |
| HTTP 401 | Set the same `MCP_HTTP_TOKEN` on server and client |

## Exercises

1. Add a `list_tickets` tool with an output schema, and a `tickets://open` resource.
2. Replace keyword search with project 06's hybrid search (BM25 + vectors).
3. Add **completions** for the `kb://docs/{id}` template so hosts can autocomplete document ids.
4. Implement a **stateful** HTTP server (session ids) and send a `notifications/resources/list_changed` when a document file changes on disk.
5. Add an `update_document` tool guarded by an allow-list of editable docs; discuss why annotations alone are not enough.
6. Use the API-side **MCP connector** (Book 08): expose the HTTP server through a tunnel and call it from the Messages API with `mcp_servers` + `mcp_toolset`.
