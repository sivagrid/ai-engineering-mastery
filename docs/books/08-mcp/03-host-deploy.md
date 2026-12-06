# Worked Example: Your Own MCP Host

Claude Code and Claude Desktop are MCP hosts. Your own backend can be one too: a NestJS agent that connects to MCP
servers and offers their tools to Claude through the Messages API. This keeps tools reusable across Claude Code,
Desktop and your product.

## Architecture

```mermaid
sequenceDiagram
  participant U as User
  participant A as Your agent (host)
  participant M as MCP client(s)
  participant S as MCP server
  participant C as Claude API
  A->>M: connect + tools/list (once, cached)
  U->>A: question
  A->>C: messages.create(tools = MCP tools as Claude tools)
  C-->>A: tool_use {name, input}
  A->>M: tools/call {name, arguments}
  M->>S: JSON-RPC
  S-->>M: result
  M-->>A: content
  A->>C: tool_result
  C-->>A: final answer
  A-->>U: answer
```

## Step 1 — Connect and discover tools

```ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type Anthropic from "@anthropic-ai/sdk";

export async function connectKb(): Promise<Client> {
  const client = new Client({ name: "ops-agent", version: "1.0.0" });
  await client.connect(new StdioClientTransport({ command: "node", args: ["11-mcp-servers/dist/stdio.js"] }));
  return client;
}

/** MCP tool definitions map almost 1:1 onto Claude tool definitions. Prefix names to avoid collisions. */
export async function toClaudeTools(server: string, client: Client): Promise<Anthropic.Tool[]> {
  const { tools } = await client.listTools();
  return tools.map((t) => ({
    name: `${server}__${t.name}`,
    description: t.description ?? t.title ?? t.name,
    input_schema: t.inputSchema as Anthropic.Tool.InputSchema,
  }));
}
```

## Step 2 — The tool loop with MCP execution

```ts
export async function ask(anthropic: Anthropic, mcp: Map<string, Client>, tools: Anthropic.Tool[], question: string) {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: question }];
  for (let turn = 0; turn < 8; turn++) {
    const res = await anthropic.messages.create({ model: "claude-opus-5-5", max_tokens: 4096, tools, messages });
    messages.push({ role: "assistant", content: res.content });
    if (res.stop_reason !== "tool_use") return res;
    const results = await Promise.all(
      res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use").map(async (b) => {
        const [server, tool] = b.name.split("__") as [string, string];
        const r = await mcp.get(server)!.callTool({ name: tool, arguments: b.input as Record<string, unknown> });
        const text = (r.content as { type: string; text?: string }[]).map((c) => c.text ?? `[${c.type}]`).join("\n");
        return { type: "tool_result" as const, tool_use_id: b.id, content: text, is_error: Boolean(r.isError) };
      }),
    );
    messages.push({ role: "user", content: results });   // all results in one message
  }
  throw new Error("Tool loop exceeded 8 turns");
}
```

## Step 3 — Host responsibilities you now own

| Responsibility | Implementation |
|---|---|
| Which servers and tools are exposed | Allow-list servers per user/tenant; filter tools by annotations or explicit config |
| Consent and approvals | Before calling tools without `readOnlyHint` (or on your deny list), ask the user (Book 09) |
| Context budget | Truncate or summarise large tool results before returning them to Claude |
| Credentials | Each server gets only the credentials it needs (env vars at spawn, OAuth for remote servers) |
| Lifecycle | Reconnect on transport errors; close clients on shutdown; cache `tools/list` and refresh on `list_changed` |
| Observability | Log every `tools/call` with server, tool, duration, error and a redacted-argument summary |

Capstone C2 (AI Software Engineering Assistant) uses this pattern. Its review agent consumes the capstone's own MCP
server, and the same server is registered in Claude Code via `.mcp.json`.

## Alternative: let Anthropic be the client

If your MCP server is reachable over HTTPS, the **MCP connector** (previous chapter) removes Steps 1–2: pass
`mcp_servers` + `mcp_toolset` and Anthropic's API calls the server. Choose your own host for local servers, custom
approval logic or filtering; choose the connector for simplicity with remote servers.

# Deploying MCP Servers

## Local (stdio)

- Ship as an npm package with a `bin`, or as a built `dist/stdio.js`.
- Document required env vars. Validate them at startup and fail with a clear message on stderr.
- Keep startup fast: hosts launch servers at session start.

## Remote (Streamable HTTP)

```mermaid
flowchart LR
  H[MCP hosts<br/>Claude Code · connectors · agents] -->|HTTPS + OAuth| LB[Load balancer / API gateway<br/>TLS, rate limits, WAF]
  LB --> P1[MCP server pod]
  LB --> P2[MCP server pod]
  P1 & P2 --> IDP[(Identity provider<br/>OAuth 2.1)]
  P1 & P2 --> BACK[(Backend APIs / DB<br/>least-privilege service creds)]
  P1 & P2 --> OBS[Logs · metrics · traces]
```

Checklist:

- [ ] Stateless mode for easy scaling, or sticky sessions if you need server-initiated messages.
- [ ] OAuth 2.1 per the MCP authorization spec; tokens audience-bound to this server; per-user authorization in each tool.
- [ ] Rate limiting per client and per tool; payload size limits; timeouts on downstream calls.
- [ ] Input validation in every handler (schemas are the first line, not the last).
- [ ] Structured logs of tool calls (no secrets or full payloads), metrics (latency, error rate per tool), alerts.
- [ ] Versioning: add tools freely; rename or remove only with a deprecation period. Notify `list_changed` when tools change.
- [ ] Container image with a non-root user; health endpoint; graceful shutdown.

## Operating tips

- **Tool sprawl:** dozens of tools bloat every host's context window. Group capabilities, or split servers by domain.
- **Output size:** cap and paginate tool outputs; return `resource_link`s for large artefacts.
- **Determinism:** the same input should give the same output where possible. It makes evals and debugging feasible.
- **Docs for humans and models:** README for operators; tool descriptions for models; an example prompt set for evals.
