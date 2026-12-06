import { createHash } from "node:crypto";
import type { GatewayRequest, GatewayResponse } from "./types.js";

/**
 * Exact-match response cache keyed by a hash of the normalised request (+ tenant, to prevent cross-tenant leaks).
 * Semantic caches (embedding similarity) raise hit rates but can return wrong answers for subtly different
 * questions — use them only for FAQ-like traffic with evals (Book 11).
 */
export class ResponseCache {
  private store = new Map<string, { value: GatewayResponse; expires: number }>();
  hits = 0;
  misses = 0;
  constructor(private readonly ttlMs: number, private readonly maxEntries = 1000, private readonly now = () => Date.now()) {}

  key(tenant: string, model: string, req: GatewayRequest): string {
    const normalised = JSON.stringify({ tenant, model, system: req.system?.trim() ?? "", messages: req.messages.map((m) => [m.role, m.content.trim()]), max: req.maxTokens ?? null });
    return createHash("sha256").update(normalised).digest("hex");
  }

  get(key: string): GatewayResponse | undefined {
    const e = this.store.get(key);
    if (!e || e.expires < this.now()) {
      if (e) this.store.delete(key);
      this.misses++;
      return undefined;
    }
    this.hits++;
    return e.value;
  }

  set(key: string, value: GatewayResponse): void {
    if (this.store.size >= this.maxEntries) this.store.delete(this.store.keys().next().value!); // FIFO eviction
    this.store.set(key, { value, expires: this.now() + this.ttlMs });
  }
}
