/**
 * Provider-neutral LLM interface used throughout this project.
 * Application code depends on this abstraction (Dependency Inversion), so the same prompt code
 * runs against the free deterministic MockProvider in tests and the real Claude API in production.
 */
export type Role = "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
}

export interface CompletionRequest {
  system?: string;
  messages: ChatMessage[];
  maxTokens?: number;
  /** Stop generating when one of these strings appears. */
  stopSequences?: string[];
  /** Free-form label used by the mock provider and in logs (e.g. "classify-ticket"). */
  task?: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export interface CompletionResponse {
  text: string;
  model: string;
  stopReason: "end_turn" | "max_tokens" | "stop_sequence" | "refusal" | "other";
  usage: Usage;
  latencyMs: number;
}

export interface LlmProvider {
  readonly name: string;
  complete(request: CompletionRequest): Promise<CompletionResponse>;
}

export class LlmError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/** Rough token estimate (≈4 chars per token for English). Use the provider's token counter for billing-grade numbers. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4);
