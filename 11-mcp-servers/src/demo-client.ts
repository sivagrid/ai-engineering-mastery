/** A minimal MCP client: spawns the stdio server, lists capabilities, calls a tool, reads a resource, gets a prompt. */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", "src/stdio.ts"], stderr: "inherit" });
const client = new Client({ name: "demo-client", version: "1.0.0" });
await client.connect(transport);

console.log("Server:", client.getServerVersion());
console.log("Tools:", (await client.listTools()).tools.map((t) => t.name));
console.log("Resources:", (await client.listResources()).resources.map((r) => r.uri));
console.log("Prompts:", (await client.listPrompts()).prompts.map((p) => p.name));

const result = await client.callTool({ name: "search_docs", arguments: { query: "how long does a rollback take", limit: 2 } });
console.log("\nsearch_docs ->\n" + (result.content as { type: string; text: string }[])[0]!.text);

const index = await client.readResource({ uri: "kb://index" });
console.log("\nkb://index ->\n" + (index.contents[0] as { text: string }).text);

const prompt = await client.getPrompt({ name: "answer_with_citations", arguments: { question: "When can we deploy?" } });
console.log("\nprompt answer_with_citations ->", JSON.stringify(prompt.messages[0]).slice(0, 160) + "...");
await client.close();
