#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CodeAssistant } from "../assistant.js";
import { createCodeAssistantServer } from "./server.js";

const assistant = CodeAssistant.fromEnv();
await createCodeAssistantServer(assistant).connect(new StdioServerTransport());
console.error(`[code-assistant] MCP server ready (repo: ${assistant.root}, model: ${assistant.model.name})`);
