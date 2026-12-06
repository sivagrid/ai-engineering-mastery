import { ProviderError } from "./types.js";

export interface RetryOptions {
  attempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

/** Exponential backoff with full jitter; retries only errors marked retryable (429, 5xx, timeouts, network). */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, opts: RetryOptions): Promise<T> {
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const random = opts.random ?? Math.random;
  let lastError: unknown;
  for (let attempt = 1; attempt <= opts.attempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (e) {
      lastError = e;
      const retryable = e instanceof ProviderError ? e.retryable : true;
      if (!retryable || attempt === opts.attempts) throw e;
      const cap = Math.min(opts.maxDelayMs, opts.baseDelayMs * 2 ** (attempt - 1));
      await sleep(Math.floor(random() * cap));
    }
  }
  throw lastError;
}

/**
 * Circuit breaker: after `failureThreshold` consecutive failures the circuit OPENS and calls fail fast for
 * `cooldownMs`; then one trial call is allowed (HALF_OPEN); success closes it, failure re-opens it.
 */
export class CircuitBreaker {
  private failures = 0;
  private openedAt = 0;
  state: "closed" | "open" | "half_open" = "closed";

  constructor(readonly name: string, private readonly failureThreshold = 5, private readonly cooldownMs = 30_000, private readonly now = () => Date.now()) {}

  canRequest(): boolean {
    if (this.state === "open" && this.now() - this.openedAt >= this.cooldownMs) this.state = "half_open";
    return this.state !== "open";
  }

  onSuccess(): void {
    this.failures = 0;
    this.state = "closed";
  }

  onFailure(): void {
    this.failures++;
    if (this.state === "half_open" || this.failures >= this.failureThreshold) {
      this.state = "open";
      this.openedAt = this.now();
    }
  }
}

export function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return Promise.race([
    fn(controller.signal),
    new Promise<T>((_, reject) => controller.signal.addEventListener("abort", () => reject(new ProviderError(`timed out after ${ms} ms`, true, 504)))),
  ]).finally(() => clearTimeout(timer));
}
