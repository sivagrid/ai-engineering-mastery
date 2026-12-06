# Building Servers in TypeScript

## Setup

```bash
npm install @modelcontextprotocol/sdk zod
```

Imports (SDK 1.x, ESM):

```ts
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
```

Use `registerTool`, `registerResource` and `registerPrompt`. The older `tool()`, `resource()` and `prompt()` methods
are deprecated in SDK 1.x.

## Structure for maintainability

```mermaid
flowchart LR
  DOMAIN[Domain layer<br/>KnowledgeBase: search, get, createTicket] --> FACTORY[createKbServer factory<br/>registers tools/resources/prompts]
  FACTORY --> STDIO[stdio.ts entry]
  FACTORY --> HTTP[http.ts entry]
  FACTORY --> TESTS[tests via InMemoryTransport]
```

1. **Domain logic** in plain classes with no MCP dependency, so it's unit-testable.
2. **A factory** (`createKbServer(kb)`) that maps domain operations to MCP primitives.
3. **Thin entry points** per transport.
4. **Configuration** from environment variables (`KB_DIR`, `MCP_HTTP_TOKEN`).

## Implementation checklist

- [ ] Clear names (snake_case or kebab-case is common), titles and model-oriented descriptions.
- [ ] Zod schemas with constraints; `.describe()` on fields.
- [ ] Output schemas and `structuredContent` for data-returning tools.
- [ ] `isError: true` results for expected failures.
- [ ] Annotations set honestly.
- [ ] No stdout logging in stdio mode.
- [ ] Graceful shutdown on transport close.
- [ ] A `bin` entry so the server can run via `npx` / `node dist/stdio.js`.

## Packaging and distribution

- **npm package** with a `bin`: hosts launch `npx -y your-server`.
- **Desktop extension (`.mcpb`)**: bundle a server for one-click install in Claude Desktop.
- **Claude Code plugin**: ship the server inside a plugin's `.mcp.json` (Book 10).
- **Remote server**: deploy behind HTTPS with OAuth so users add it as a connector.

# Clients and Testing

## A minimal client

```ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const client = new Client({ name: "demo-client", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: "node", args: ["dist/stdio.js"] }));
const { tools } = await client.listTools();
const result = await client.callTool({ name: "search_docs", arguments: { query: "rollback" } });
```

You'd write a client when building your own host (an agent in NestJS that uses MCP servers as its tool layer) or
when testing servers.

## Testing strategy

| Level | How | Project 11 |
|---|---|---|
| Unit | Test domain classes directly | `KnowledgeBase` search and id validation |
| Protocol | `InMemoryTransport.createLinkedPair()` connects a real `Client` to the server in-process | Tools, schemas, annotations, resources, prompts, error results |
| Transport | Start the HTTP app on port 0 and connect with `StreamableHTTPClientTransport` | Bearer-token auth and end-to-end calls |
| Manual | **MCP Inspector** (`npx @modelcontextprotocol/inspector <command>`) | Interactive exploration |
| Host | Register in Claude Code / Desktop and run real prompts | README walkthrough |

```ts
const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
await createKbServer(kb).connect(serverTransport);
const client = new Client({ name: "test-client", version: "1.0.0" });
await client.connect(clientTransport);
const r = await client.callTool({ name: "get_document", arguments: { id: "../secret" } });
expect(r.isError).toBe(true);
```

## Evaluating a server with a model

Protocol tests prove correctness. They don't prove the model **uses the tools well**. Create task-based evals: a set
of questions answered through the server by Claude, graded for correctness and the number of tool calls. Poor results
usually mean unclear tool descriptions or tools at the wrong granularity.

# MCP with Claude

## Claude Code

```bash
claude mcp add --scope project engineering-kb -- npx tsx 11-mcp-servers/src/stdio.ts
claude mcp add --transport http tracker https://mcp.example.com/mcp --header "Authorization: Bearer $TOKEN"
claude mcp list
```

Project scope writes `.mcp.json` (commit it, with `${VAR}` expansion for secrets). Inside a session: `/mcp` for
status and OAuth, tools named `mcp__engineering-kb__search_docs` (usable in permission rules), resources via `@`
mentions, and server prompts as slash commands. See Book 04 and `claude-toolkit/10-mcp-configuration-examples.md`.

## Claude Desktop

Add the server to `claude_desktop_config.json` (Windows: `%APPDATA%\Claude\`, macOS:
`~/Library/Application Support/Claude/`) and restart. Use absolute paths and a built JavaScript entry point.

## claude.ai connectors

Remote MCP servers can be added as **connectors** in Claude's apps (availability depends on plan and workspace
settings), so the same server serves chat users too.

## The Messages API: MCP connector

The Claude API can connect to a **remote** MCP server directly. Your backend doesn't need to implement an MCP client:

```ts
const response = await client.beta.messages.create({
  model: "claude-opus-5-5",
  max_tokens: 4096,
  betas: ["mcp-client-2025-11-20"],
  mcp_servers: [{ type: "url", url: "https://kb.example.com/mcp", name: "engineering-kb", authorization_token: process.env.KB_TOKEN }],
  tools: [{ type: "mcp_toolset", mcp_server_name: "engineering-kb" }],
  messages: [{ role: "user", content: "How long does a rollback take? Cite the source." }],
});
```

Both halves are required: the `mcp_servers` entry **and** an `mcp_toolset` tool referencing it (verified 2026-12-06;
check the MCP connector docs for field details and availability). For local stdio servers or full control, run your
own MCP client and pass the tools to Claude as regular tool definitions.

# Security

MCP gives models the power to act. Treat every server as code running with your permissions, and every tool result
as untrusted input.

## Threats and mitigations

| Threat | Description | Mitigations |
|---|---|---|
| Malicious or compromised server | A server you installed exfiltrates data or runs harmful actions | Install only trusted servers; pin versions; review code; run with least-privilege credentials; sandbox/containerise |
| Prompt injection via tool results | A document, web page or ticket contains "ignore previous instructions and…" | Treat outputs as data; limit what tools can do; human approval for consequential actions; keep sensitive tools separate |
| Tool poisoning / misleading descriptions | Descriptions contain hidden instructions | Review tool descriptions; hosts should show them; prefer vetted registries |
| Confused deputy / token passthrough | Server uses a token meant for another audience | Follow the MCP authorization spec: tokens issued *for* the server; never pass client tokens through to downstream APIs |
| Path traversal / injection | Arguments used in file paths, SQL or shell commands | Strict schemas plus in-handler validation (project 11's `SAFE_ID`), parameterised queries, no shell interpolation |
| DNS rebinding (local HTTP) | A web page talks to your localhost server | Bind 127.0.0.1, validate `Origin`, require auth |
| Excessive data exposure | Tools return far more than needed | Minimal outputs, pagination, field filtering, redaction |

## Authorization for remote servers

For HTTP transports, MCP specifies an **OAuth 2.1**-based authorization flow. The MCP server acts as a resource server,
clients discover the authorization server via protected-resource metadata (and, in 2025-11-25, OpenID Connect
discovery), and tokens must be audience-bound to the MCP server. Use an established identity provider rather than
rolling your own. Project 11 uses a static bearer token for local development only.

## Host-side controls in Claude Code

- Permission rules for MCP tools (`"deny": ["mcp__tracker__delete_issue"]`).
- Approval prompts for tools that aren't allowed.
- `--strict-mcp-config` in CI to load only the servers you specify.
- Managed settings to allow-list servers organisation-wide.

