import Anthropic from "@anthropic-ai/sdk";
import { MODEL } from "../lib/client.js";

/**
 * Typed error handling. The SDK already retries 408/409/429/5xx and connection errors (maxRetries, default 2)
 * with exponential backoff and honours retry-after. Catch most-specific first.
 */
export async function run(client: Anthropic) {
  const outcomes: string[] = [];
  const attempt = async (label: string, params: Anthropic.MessageCreateParamsNonStreaming) => {
    try {
      await client.messages.create(params);
      outcomes.push(`${label}: ok`);
    } catch (error) {
      if (error instanceof Anthropic.BadRequestError) outcomes.push(`${label}: 400 bad request — ${error.message.slice(0, 90)}`);
      else if (error instanceof Anthropic.AuthenticationError) outcomes.push(`${label}: 401 check ANTHROPIC_API_KEY`);
      else if (error instanceof Anthropic.RateLimitError) outcomes.push(`${label}: 429 rate limited (after SDK retries)`);
      else if (error instanceof Anthropic.APIError) outcomes.push(`${label}: API error ${error.status}`);
      else throw error;
    }
  };
  // Legacy parameter that current models reject -> 400 (not retried; fix the request instead)
  await attempt("temperature", { model: MODEL(), max_tokens: 100, temperature: 0, messages: [{ role: "user", content: "hi" }] } as Anthropic.MessageCreateParamsNonStreaming);
  // Legacy thinking budget -> 400
  await attempt("budget_tokens", { model: MODEL(), max_tokens: 2000, thinking: { type: "enabled", budget_tokens: 1024 }, messages: [{ role: "user", content: "hi" }] });
  // Correct modern request
  await attempt("adaptive", { model: MODEL(), max_tokens: 2000, thinking: { type: "adaptive" }, output_config: { effort: "low" }, messages: [{ role: "user", content: "hi" }] });
  outcomes.forEach((o) => console.log(o));
  return outcomes;
}
