#!/usr/bin/env node
/**
 * stdio transport: the host (Claude Code, Claude Desktop) launches this process and talks JSON-RPC over stdin/stdout.
 * IMPORTANT: never write logs to stdout — it is the protocol channel. Use stderr.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { kbDir } from "./config.js";
import { KnowledgeBase } from "./kb.js";
import { createKbServer } from "./server.js";

const kb = new KnowledgeBase(kbDir());
const server = createKbServer(kb);
await server.connect(new StdioServerTransport());
console.error(`[engineering-kb] MCP server ready on stdio (${kb.list().length} documents from ${kbDir()})`);
