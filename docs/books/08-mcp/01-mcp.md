# Why MCP

Every AI application needs context and actions: read a ticket, query a database, search docs, create a pull request.
Before MCP, each pairing of AI app and tool needed custom glue (M apps × N tools integrations). The **Model Context
Protocol (MCP)** is an open standard, introduced by Anthropic in November 2024 and now developed in the open, that
defines how AI applications connect to external tools and data. Build a server once and any MCP host can use it:
Claude Code, Claude Desktop, claude.ai connectors, IDEs, other vendors' assistants, your own agents.

```mermaid
flowchart LR
  subgraph Before[Without MCP: M × N integrations]
    A1[App 1] --- T1[GitHub]
    A1 --- T2[Postgres]
    A2[App 2] --- T1
    A2 --- T2
    A3[App 3] --- T1
    A3 --- T2
  end
  subgraph After[With MCP: M + N]
    B1[App 1] --- P((MCP))
    B2[App 2] --- P
    B3[App 3] --- P
    P --- S1[GitHub server]
    P --- S2[Postgres server]
  end
```

A common analogy: MCP is to AI apps what USB-C is to devices, or what the Language Server Protocol is to editors.

> **Versions.** This book follows MCP specification **2025-11-25** (the latest version supported by
> `@modelcontextprotocol/sdk` 1.32 at verification time, 2026-12-06). Highlights of that revision include OpenID
> Connect discovery for authorization, icons on tools/resources/prompts, incremental scope consent, tool-name
> guidance, URL-mode elicitation, and tool calling inside sampling. See the changelog link in References.

# Architecture

## Hosts, clients and servers

| Role | What it is | Examples |
|---|---|---|
| **Host** | The AI application the user interacts with; manages one or more clients and decides what the model sees | Claude Desktop, Claude Code, an IDE, your NestJS agent |
| **Client** | A connection manager inside the host; one client per server, 1:1 | Created by the host via the SDK's `Client` |
| **Server** | A program exposing capabilities over MCP | Project 11's `engineering-kb`, GitHub, Postgres, filesystem servers |

```mermaid
flowchart TB
  subgraph Host[Host application e.g. Claude Code]
    LLM[Model]
    C1[MCP client 1]
    C2[MCP client 2]
  end
  C1 <-->|JSON-RPC over stdio| S1[Local server<br/>engineering-kb]
  C2 <-->|JSON-RPC over Streamable HTTP| S2[Remote server<br/>issue tracker]
  S1 --> D1[(Markdown docs)]
  S2 --> D2[(SaaS API)]
  LLM -. decides tool calls .-> C1
```

The host is responsible for user consent and approvals, deciding which tools to expose to the model, and
injecting results into the model's context. The model never talks to servers directly.

## Server primitives

| Primitive | Controlled by | Purpose | Project 11 |
|---|---|---|---|
| **Tools** | Model (the LLM decides to call them) | Actions and computations with JSON-Schema inputs | `search_docs`, `get_document`, `create_ticket` |
| **Resources** | Application/host (user selects or app attaches) | Read-only, URI-addressable data | `kb://index`, `kb://docs/{id}` |
| **Prompts** | User (explicitly invoked, e.g. as slash commands) | Reusable prompt templates with arguments | `answer_with_citations`, `incident_summary` |

## Client primitives (server → client requests)

| Primitive | Purpose |
|---|---|
| **Sampling** | Server asks the host's model for a completion (lets servers use AI without their own API keys; the host keeps control and can require approval) |
| **Roots** | Host tells the server which directories or URIs it may operate within |
| **Elicitation** | Server asks the user for structured input, or (URL mode) sends the user to a URL to complete an action |

Utility features include logging, progress notifications, cancellation, completion (argument autocomplete) and
`list_changed` notifications.

# The Protocol

MCP messages are **JSON-RPC 2.0**: requests (with `id`), responses (`result` or `error`) and notifications (no `id`).

## Lifecycle

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: initialize {protocolVersion, capabilities, clientInfo}
  S-->>C: result {protocolVersion, capabilities, serverInfo}
  C->>S: notifications/initialized
  Note over C,S: operation phase
  C->>S: tools/list
  S-->>C: {tools:[...]}
  C->>S: tools/call {name, arguments}
  S-->>C: {content:[...], structuredContent, isError?}
  S--)C: notifications/tools/list_changed (optional)
  Note over C,S: shutdown: close transport
```

**Capability negotiation.** In `initialize`, both sides declare what they support (`tools`, `resources`, `prompts`,
`logging`, `sampling`, `roots`, `elicitation` …). A party must only use features both sides advertised. Real
response from project 11's built server:

```json
{"result":{"protocolVersion":"2025-11-25","capabilities":{"tools":{"listChanged":true},"resources":{"listChanged":true},"prompts":{"listChanged":true}},"serverInfo":{"name":"engineering-kb","version":"1.0.0"}},"jsonrpc":"2.0","id":1}
```

## Core methods

| Area | Methods |
|---|---|
| Tools | `tools/list`, `tools/call` |
| Resources | `resources/list`, `resources/templates/list`, `resources/read`, `resources/subscribe` |
| Prompts | `prompts/list`, `prompts/get` |
| Utilities | `ping`, `completion/complete`, `logging/setLevel`, `notifications/progress`, `notifications/cancelled` |

## Errors

- **Protocol errors** use JSON-RPC error objects (unknown method, invalid params).
- **Tool execution errors** should be returned as a normal result with `isError: true` and a helpful message, so the
  model can see it and recover. Project 11's `get_document` does this.

# Transports

| Transport | How | Use |
|---|---|---|
| **stdio** | Host launches the server as a subprocess; newline-delimited JSON-RPC over stdin/stdout | Local tools, CLIs, desktop apps |
| **Streamable HTTP** | Client POSTs JSON-RPC to one endpoint (e.g. `/mcp`); the server replies with JSON or an SSE stream; optional session ids | Remote/shared servers, SaaS, multi-user |
| HTTP+SSE (legacy) | Older two-endpoint transport | Deprecated; supported for backwards compatibility |

## stdio rules

- **stdout is the protocol channel.** Never `console.log` in a stdio server; log to stderr.
- The host owns the process lifecycle; read configuration from env vars and args.

## Streamable HTTP rules

- Clients send `Accept: application/json, text/event-stream`.
- **Stateless mode:** a new server/transport per request; easy horizontal scaling (project 11).
- **Stateful mode:** the server issues an `Mcp-Session-Id` header, which allows server-initiated messages over a GET SSE stream and resumability.
- Validate `Origin` and bind to localhost for local servers to prevent DNS-rebinding attacks. Use TLS and authorization for remote servers.

```ts
app.post("/mcp", async (req, res) => {
  const server = createKbServer(kb);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });  // stateless
  res.on("close", () => { void transport.close(); void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
```

# Tools

Tools are functions the model can call. Each has a name, title, description, **input schema**, optional **output
schema** and **annotations**.

```ts
server.registerTool(
  "search_docs",
  {
    title: "Search engineering docs",
    description: "Search the engineering handbook (deploys, incidents, API rules, databases, security, on-call). Use before answering policy questions.",
    inputSchema: { query: z.string().min(2), limit: z.number().int().min(1).max(10).default(3) },
    outputSchema: { hits: z.array(z.object({ id: z.string(), title: z.string(), score: z.number(), snippet: z.string() })) },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ query, limit }) => {
    const hits = kb.search(query, limit);
    return { content: [{ type: "text", text: format(hits) }], structuredContent: { hits } };
  },
);
```

## Tool result content

`content` is an array of blocks: `text`, `image`, `audio`, `resource_link` or embedded `resource`.
`structuredContent` carries JSON matching `outputSchema` for programmatic consumers.

## Annotations

| Annotation | Meaning |
|---|---|
| `readOnlyHint` | Doesn't modify its environment |
| `destructiveHint` | May perform destructive updates |
| `idempotentHint` | Repeated calls with the same args have no additional effect |
| `openWorldHint` | Interacts with external entities (e.g. the web) |

Annotations are **hints** for host UX (e.g. auto-approving read-only tools). They are not security guarantees:
hosts must not trust annotations from untrusted servers.

## Designing good tools

- Name and describe for the **model**: what it does, *when* to use it, what it returns.
- Prefer a few high-level tools (`search_docs`) over many low-level ones (`list_files`, `read_file`, `grep_file`).
- Constrain inputs (enums, min/max, patterns), and validate again inside the handler.
- Return concise, relevant output. Large dumps waste the host's context window. Paginate or summarise.
- Make errors actionable: say what went wrong and what to do instead.

# Resources

Resources are read-only data identified by URIs. The *host* decides how to use them (attach to context, let the user
pick, show in UI).

```ts
server.registerResource("kb-index", "kb://index", { title: "Knowledge base index", mimeType: "text/markdown" },
  async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: renderIndex() }] }));

server.registerResource(
  "kb-document",
  new ResourceTemplate("kb://docs/{id}", { list: async () => ({ resources: listDocs() }) }),
  { title: "Handbook document", mimeType: "text/markdown" },
  async (uri, { id }) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: kb.get(String(id))!.body }] }),
);
```

- **Static resources** have fixed URIs; **templates** (RFC 6570 URI templates) cover families of resources.
- Custom schemes (`kb://`, `db://`) are fine.
- Servers can support `resources/subscribe` and notify on updates.
- In Claude Code, resources can be referenced with `@` mentions.

# Prompts

Prompts are user-invoked templates, often surfaced as slash commands:

```ts
server.registerPrompt(
  "answer_with_citations",
  { title: "Answer from the handbook", description: "Answer a question using search_docs and cite kb:// URIs", argsSchema: { question: z.string() } },
  ({ question }) => ({
    messages: [{ role: "user", content: { type: "text", text: `Answer using only the engineering handbook. First call search_docs ... Question: ${question}` } }],
  }),
);
```

Prompts can embed resources (project 11's `incident_summary` embeds the incident policy document), which makes them
a clean way to package workflows that combine instructions and context.
