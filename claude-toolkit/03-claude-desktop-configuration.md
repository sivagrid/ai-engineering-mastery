# Claude Desktop Configuration Guide

> Verified 2026-12-06. Claude Desktop reads local MCP servers from `claude_desktop_config.json`. See
> https://modelcontextprotocol.io/quickstart/user for the current walkthrough.

## Config file location

| OS | Path |
|---|---|
| Windows | `%APPDATA%\Claude\claude_desktop_config.json` |
| macOS | `~/Library/Application Support/Claude/claude_desktop_config.json` |

Open it from the app: **Settings → Developer → Edit Config**. Restart Claude Desktop after editing.

## Examples (ready to copy: `mcp-configs/claude_desktop_config.example.json`)

```json
{
  "mcpServers": {
    "engineering-kb": {
      "command": "node",
      "args": ["C:/path/to/ai-engineering-mastery/11-mcp-servers/dist/stdio.js"],
      "env": { "KB_DIR": "C:/path/to/ai-engineering-mastery/11-mcp-servers/data/kb" }
    },
    "code-assistant": {
      "command": "node",
      "args": ["C:/path/to/ai-engineering-mastery/capstone-projects/ai-code-reviewer/dist/mcp/stdio.js"],
      "env": { "REPO_ROOT": "C:/path/to/your/repo" }
    }
  }
}
```

## Rules

1. Use **absolute paths** and a built JavaScript entry (`node dist/...js`). `npx tsx` works but starts slower and needs PATH set up.
2. Put secrets in `env` on your machine only. Never commit a real config, and keep it out of screenshots.
3. Servers run with **your user's permissions**. Only install servers you trust, and scope them (e.g. `REPO_ROOT`).
4. stdio servers must log to **stderr**; stdout is the protocol.
5. Desktop extensions (`.mcpb`) give one-click installs of packaged servers.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Server not listed | JSON syntax error (trailing comma), wrong path, app not restarted |
| Server listed as failed | Run the exact command in a terminal; check env vars; check app logs (Settings → Developer) |
| Tools appear but fail | Check server stderr for stack traces; validate inputs; permissions on the target folders |
| Windows path issues | Use forward slashes or escaped backslashes (`C:\path`) |
