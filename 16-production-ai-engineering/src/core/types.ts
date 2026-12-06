export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface GatewayRequest {
  model?: string;
  system?: string;
  messages: ChatMessage[];
  maxTokens?: number;
  /** Optional: validate the model output as JSON against this list of required keys. */
  requireJsonKeys?: string[];
  cache?: boolean;
}

export interface RequestContext {
  tenant: string;
  requestId: string;
}

export interface ProviderResponse {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface Provider {
  readonly name: string;
  complete(req: GatewayRequest, model: string, signal?: AbortSignal): Promise<ProviderResponse>;
}

export class ProviderError extends Error {
  constructor(message: string, readonly retryable: boolean, readonly status?: number) {
    super(message);
    this.name = "ProviderError";
  }
}

export class GatewayError extends Error {
  constructor(message: string, readonly status: number, readonly code: string, readonly retryAfterSeconds?: number) {
    super(message);
    this.name = "GatewayError";
  }
}

export interface GatewayResponse {
  text: string;
  model: string;
  provider: string;
  cached: boolean;
  usage: { inputTokens: number; outputTokens: number; costUsd: number };
  guardrails: { inputRedactions: number; outputRedactions: number; injectionSuspected: boolean };
  requestId: string;
  latencyMs: number;
}
