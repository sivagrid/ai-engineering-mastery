# MCP Configuration Examples

> Verified 2026-12-06 (https://code.claude.com/docs/en/mcp). Book 08 explains the protocol; project 11 is a working server.

## Claude Code: CLI

```bash
# Local stdio server, shared with the team (.mcp.json)
claude mcp add --scope project engineering-kb -- npx tsx 11-mcp-servers/src/stdio.ts
# Remote HTTP server with a header
claude mcp add --transport http tracker https://mcp.example.com/mcp --header "Authorization: Bearer $TRACKER_TOKEN"
# Inspect
claude mcp list
claude mcp get engineering-kb
claude mcp remove engineering-kb
```

Scopes: `local` (default; `~/.claude.json`, this project, private), `project` (`.mcp.json`, committed), `user` (all projects).

## Claude Code: `.mcp.json` (see `mcp-configs/project.mcp.json`)

```json
{
  "mcpServers": {
    "engineering-kb": {
      "command": "npx",
      "args": ["tsx", "11-mcp-servers/src/stdio.ts"],
      "env": { "KB_DIR": "${KB_DIR:-11-mcp-servers/data/kb}" }
    },
    "tracker": {
      "type": "http",
      "url": "${TRACKER_URL}/mcp",
      "headers": { "Authorization": "Bearer ${TRACKER_TOKEN}" }
    }
  }
}
```

`${VAR}` and `${VAR:-default}` expand in `command`, `args`, `env`, `url` and `headers`, so secrets stay in your
environment, not in git.

## Permissions for MCP tools

```json
{ "permissions": { "allow": ["mcp__engineering-kb__search_docs"], "deny": ["mcp__tracker__delete_issue"] } }
```

## Claude Desktop

See [03-claude-desktop-configuration.md](03-claude-desktop-configuration.md) and `mcp-configs/claude_desktop_config.example.json`.

## Claude API (MCP connector, beta)

```ts
await client.beta.messages.create({
  model: "claude-opus-5-5", max_tokens: 4096, betas: ["mcp-client-2025-11-20"],
  mcp_servers: [{ type: "url", url: "https://kb.example.com/mcp", name: "engineering-kb", authorization_token: process.env.KB_TOKEN }],
  tools: [{ type: "mcp_toolset", mcp_server_name: "engineering-kb" }],
  messages: [{ role: "user", content: "How long does a rollback take?" }],
});
```
