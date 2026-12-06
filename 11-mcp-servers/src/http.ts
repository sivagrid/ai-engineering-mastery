/**
 * Streamable HTTP transport (stateless mode): one McpServer + transport per request.
 * Binds to 127.0.0.1 and optionally requires a bearer token (MCP_HTTP_TOKEN). For remote deployment add proper
 * OAuth (see the MCP authorization spec), TLS, and rate limiting.
 */
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { type Request, type Response } from "express";
import type { Server } from "node:http";
import { kbDir } from "./config.js";
import { KnowledgeBase } from "./kb.js";
import { createKbServer } from "./server.js";

export function createHttpApp(kb: KnowledgeBase, token = process.env.MCP_HTTP_TOKEN) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.post("/mcp", async (req: Request, res: Response) => {
    if (token && req.headers.authorization !== `Bearer ${token}`) {
      res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized" }, id: null });
      return;
    }
    const server = createKbServer(kb);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });
  // Stateless servers don't support GET (server-initiated SSE stream) or DELETE (session end).
  app.all("/mcp", (_req, res) => res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null }));
  app.get("/health", (_req, res) => res.json({ status: "ok", documents: kb.list().length }));
  return app;
}

export function listen(app: ReturnType<typeof createHttpApp>, port: number): Promise<Server> {
  return new Promise((resolve) => {
    const s = app.listen(port, "127.0.0.1", () => resolve(s));
  });
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("src/http.ts")) {
  const port = Number(process.env.PORT ?? 3011);
  await listen(createHttpApp(new KnowledgeBase(kbDir())), port);
  console.error(`[engineering-kb] Streamable HTTP MCP endpoint: http://127.0.0.1:${port}/mcp`);
}
