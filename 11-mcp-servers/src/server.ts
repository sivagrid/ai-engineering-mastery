import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { KnowledgeBase } from "./kb.js";

/**
 * MCP server exposing an engineering knowledge base.
 *   Tools      (model-controlled):  search_docs, get_document, create_ticket
 *   Resources  (app-controlled):    kb://index, kb://docs/{id}
 *   Prompts    (user-controlled):   answer_with_citations, incident_summary
 */
export function createKbServer(kb: KnowledgeBase): McpServer {
  const server = new McpServer({ name: "engineering-kb", version: "1.0.0" });

  server.registerTool(
    "search_docs",
    {
      title: "Search engineering docs",
      description: "Search the engineering handbook (deploys, incidents, API rules, databases, security, on-call). Use before answering policy questions.",
      inputSchema: { query: z.string().min(2).describe("natural-language search query"), limit: z.number().int().min(1).max(10).default(3) },
      outputSchema: { hits: z.array(z.object({ id: z.string(), title: z.string(), score: z.number(), snippet: z.string() })) },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ query, limit }) => {
      const hits = kb.search(query, limit);
      const text = hits.length ? hits.map((h, i) => `[${i + 1}] ${h.title} (kb://docs/${h.id}) — ${h.snippet}`).join("\n") : "No matching documents.";
      return { content: [{ type: "text", text }], structuredContent: { hits } };
    },
  );

  server.registerTool(
    "get_document",
    {
      title: "Get a document",
      description: "Return the full Markdown of one handbook document by id (ids come from search_docs).",
      inputSchema: { id: z.string().describe("document id, e.g. deployment-guide") },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      let doc;
      try {
        doc = kb.get(id);
      } catch (e) {
        return { isError: true, content: [{ type: "text", text: (e as Error).message }] };
      }
      if (!doc) return { isError: true, content: [{ type: "text", text: `No document "${id}". Use search_docs to find valid ids.` }] };
      return { content: [{ type: "text", text: `# ${doc.title}\nOwner: ${doc.owner}\n\n${doc.body}` }] };
    },
  );

  server.registerTool(
    "create_ticket",
    {
      title: "Create a follow-up ticket",
      description: "Create a ticket for a documentation gap or follow-up action. Has side effects: only call when the user asks.",
      inputSchema: {
        title: z.string().min(5).max(120),
        severity: z.enum(["low", "medium", "high"]),
        description: z.string().min(10).max(2000),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async (input) => {
      const ticket = kb.createTicket(input);
      return { content: [{ type: "text", text: `Created ${ticket.id}: ${ticket.title} (${ticket.severity})` }], structuredContent: { ...ticket } };
    },
  );

  server.registerResource(
    "kb-index",
    "kb://index",
    { title: "Knowledge base index", description: "All documents with owners", mimeType: "text/markdown" },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "text/markdown", text: kb.list().map((d) => `- [${d.title}](kb://docs/${d.id}) — owner: ${d.owner}`).join("\n") }],
    }),
  );

  server.registerResource(
    "kb-document",
    new ResourceTemplate("kb://docs/{id}", {
      list: async () => ({ resources: kb.list().map((d) => ({ uri: `kb://docs/${d.id}`, name: d.title, mimeType: "text/markdown" })) }),
    }),
    { title: "Handbook document", mimeType: "text/markdown" },
    async (uri, { id }) => {
      const doc = kb.get(String(id));
      if (!doc) throw new Error(`Unknown document ${String(id)}`);
      return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: doc.body }] };
    },
  );

  server.registerPrompt(
    "answer_with_citations",
    {
      title: "Answer from the handbook",
      description: "Answer a question using search_docs and cite kb:// URIs",
      argsSchema: { question: z.string() },
    },
    ({ question }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Answer the question using only the engineering handbook. First call search_docs, then get_document if you need detail. Cite sources as kb://docs/<id>. If the handbook doesn't cover it, say so.\n\nQuestion: ${question}`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "incident_summary",
    { title: "Summarise an incident", description: "Draft a status update following the incident-response policy", argsSchema: { notes: z.string() } },
    ({ notes }) => ({
      messages: [
        { role: "user", content: { type: "resource", resource: { uri: "kb://docs/incident-response", mimeType: "text/markdown", text: kb.get("incident-response")?.body ?? "" } } },
        { role: "user", content: { type: "text", text: `Using the incident-response policy above, draft a status update from these notes. Include severity, impact, next update time.\n\nNotes: ${notes}` } },
      ],
    }),
  );

  return server;
}
