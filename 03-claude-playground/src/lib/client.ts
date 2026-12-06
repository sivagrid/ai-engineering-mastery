import Anthropic from "@anthropic-ai/sdk";
import { createMockApi, type MockApiOptions } from "../mock/mock-api.js";

export function loadEnv(): void {
  try {
    process.loadEnvFile();
  } catch {
    /* no .env — defaults apply */
  }
}

export const MODEL = (): string => process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

export function isLive(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.LLM_PROVIDER === "anthropic";
}

/**
 * Returns a real Anthropic client when LLM_PROVIDER=anthropic, otherwise the same SDK wired to the
 * in-process mock API. Example code is identical in both modes.
 */
export function createClient(mockOptions: MockApiOptions = {}, env: NodeJS.ProcessEnv = process.env): Anthropic {
  if (isLive(env)) {
    if (!env.ANTHROPIC_API_KEY) throw new Error("LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY (see .env.example)");
    return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  }
  const mock = createMockApi(mockOptions);
  return new Anthropic({ apiKey: "sk-ant-mock-not-a-real-key", fetch: mock.fetch, maxRetries: 2 });
}

/** Concatenate the text blocks of a response (content is a union — narrow by type). */
export function textOf(message: { content: Anthropic.ContentBlock[] }): string {
  return message.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}
