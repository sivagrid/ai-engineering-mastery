# MCP Cheat Sheet (@modelcontextprotocol/sdk 1.x, spec 2025-11-25)

| Primitive | Controlled by | Use |
|---|---|---|
| Tools | Model | Actions with JSON-Schema input (`registerTool`) |
| Resources | Application | Read-only URI data (`registerResource`, `ResourceTemplate`) |
| Prompts | User | Templates/slash commands (`registerPrompt`) |

```ts
const server = new McpServer({ name: "kb", version: "1.0.0" });
server.registerTool("search_docs", { description: "… Use when …", inputSchema: { query: z.string() }, annotations: { readOnlyHint: true } },
  async ({ query }) => ({ content: [{ type: "text", text: search(query) }] }));
await server.connect(new StdioServerTransport());   // NEVER log to stdout
```

Test: `InMemoryTransport.createLinkedPair()` + `Client` · Inspect: `npx @modelcontextprotocol/inspector <cmd>`.

Claude Code: `claude mcp add --scope project kb -- node dist/stdio.js` · `claude mcp list` · `/mcp` · tools appear as `mcp__kb__search_docs`.
`.mcp.json` supports `${VAR}` / `${VAR:-default}`.

Security: validate every argument · return `isError: true` results · least privilege · tool output = untrusted data · OAuth 2.1 for remote servers · bind local HTTP to 127.0.0.1.
