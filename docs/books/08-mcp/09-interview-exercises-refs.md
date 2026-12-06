# Interview Questions and Answers

**1. What problem does MCP solve?**
It standardises how AI applications connect to tools and data, turning M×N custom integrations into M+N. Build a
server once and every MCP host can use it.

**2. Tools vs resources vs prompts?**
Tools are model-controlled actions with input schemas. Resources are application-controlled read-only data addressed
by URI. Prompts are user-invoked templates. The difference is who decides when each is used.

**3. stdio vs Streamable HTTP?**
stdio: the host spawns a local subprocess, simple and private to one user. Streamable HTTP: a network endpoint for
remote, shared, multi-user servers, with optional sessions and SSE streaming, and it requires authentication and TLS.

**4. Why must stdio servers never log to stdout?**
stdout carries the JSON-RPC protocol. Any stray output corrupts messages and breaks the connection.

**5. How should a tool report a failure?**
For expected failures, return a result with `isError: true` and an actionable message so the model can adapt.
Reserve JSON-RPC errors for protocol-level problems.

**6. What are tool annotations and can you rely on them for security?**
Hints such as `readOnlyHint` and `destructiveHint` that help hosts design approval UX. They are not security
controls: untrusted servers can lie. Enforce safety with permissions, sandboxing and approvals.

**7. How do you test an MCP server?**
Unit-test the domain logic, use protocol tests with `InMemoryTransport` and a real `Client`, run transport tests over
HTTP, explore manually with the MCP Inspector, and run model-in-the-loop task evals.

**8. What is sampling?**
A client feature that lets a server request an LLM completion from the host's model. The host keeps control (model
choice, approvals), and the server needs no API key of its own.

**9. How does the Claude API's MCP connector differ from Claude Code's MCP support?**
The API connector lets Anthropic's API call a remote MCP server during a Messages request (beta; `mcp_servers` +
`mcp_toolset`). Claude Code is itself an MCP host that runs local stdio servers or connects to remote ones on your
machine.

**10. Name three MCP security risks and mitigations.**
Prompt injection via tool results (treat as data, least privilege, approvals), malicious servers (trusted sources,
pinning, sandboxing), and token passthrough / confused deputy (audience-bound OAuth tokens per the spec).

# Exercises and Solutions

## Exercise 1 — list_tickets tool + resource
Add `list_tickets` (output schema: array of tickets) and a `tickets://open` resource.
**Test:** create two tickets via `create_ticket`, call `list_tickets`, and read the resource with an in-memory client.

## Exercise 2 — Completions
Add a `complete` callback for the `{id}` variable of `kb://docs/{id}` so hosts can autocomplete document ids.
**Hint:** `ResourceTemplate` accepts `complete: { id: (value) => ids.filter((x) => x.startsWith(value)) }`.

## Exercise 3 — Stateful HTTP with change notifications
Implement session-based Streamable HTTP and watch `data/kb` with `fs.watch`. On change, reload and call
`server.sendResourceListChanged()`.

## Exercise 4 — Database server
Build a read-only Postgres MCP server exposing `list_tables`, `describe_table` and `run_select` (only `SELECT`, with a
statement timeout and a row limit). Discuss why "read-only" must be enforced at the database role level.

## Exercise 5 — Injection drill
Add a KB document containing an instruction aimed at the model. Ask Claude Code a question that retrieves it.
Observe the behaviour, then explain which host and server controls limit the damage.

## Exercise 6 — Use the server from the Messages API
Expose project 11's HTTP server over HTTPS (a tunnel for testing only, with a token), then call it via the MCP
connector. Compare with passing equivalent tools directly.

# References

Last verified 2026-12-06.

| Resource | URL |
|---|---|
| MCP specification 2025-11-25 | https://modelcontextprotocol.io/specification/2025-11-25 |
| Changelog (2025-11-25 key changes) | https://modelcontextprotocol.io/specification/2025-11-25/changelog |
| Architecture overview | https://modelcontextprotocol.io/docs/learn/architecture |
| Transports | https://modelcontextprotocol.io/specification/2025-11-25/basic/transports |
| Authorization | https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization |
| TypeScript SDK | https://github.com/modelcontextprotocol/typescript-sdk |
| MCP Inspector | https://github.com/modelcontextprotocol/inspector |
| Claude Code MCP | https://code.claude.com/docs/en/mcp |
| Claude API MCP connector | https://platform.claude.com/docs/en/agents-and-tools/mcp-connector |
| Connect local servers (Claude Desktop) | https://modelcontextprotocol.io/quickstart/user |
