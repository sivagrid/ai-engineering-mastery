import { ChatAnthropic } from "@langchain/anthropic";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { FakeListChatModel } from "@langchain/core/utils/testing";

/**
 * Returns a real Claude chat model when LLM_PROVIDER=anthropic, otherwise LangChain's FakeListChatModel,
 * which replies with the given responses in order (deterministic, offline).
 *
 * Note (verified 2026-12-06, @langchain/anthropic 1.6.x): ChatAnthropic's default model is an older Sonnet,
 * so always pass `model`. Do not set temperature/topP/topK for current Claude models (the API rejects them).
 */
export function createChatModel(fakeResponses: string[], env: NodeJS.ProcessEnv = process.env): BaseChatModel {
  if (env.LLM_PROVIDER === "anthropic") {
    if (!env.ANTHROPIC_API_KEY) throw new Error("LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY");
    return new ChatAnthropic({ model: env.ANTHROPIC_MODEL || "claude-opus-5-5", maxTokens: 4096, apiKey: env.ANTHROPIC_API_KEY });
  }
  return new FakeListChatModel({ responses: fakeResponses });
}
