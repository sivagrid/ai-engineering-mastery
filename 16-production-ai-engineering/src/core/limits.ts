/** Token bucket: `capacity` requests, refilled continuously at capacity/60 per second (i.e. per-minute limit). */
export class TokenBucketLimiter {
  private buckets = new Map<string, { tokens: number; updated: number }>();
  constructor(private readonly perMinute: number, private readonly now = () => Date.now()) {}

  /** Returns 0 if allowed, otherwise seconds to wait. */
  take(key: string): number {
    const t = this.now();
    const b = this.buckets.get(key) ?? { tokens: this.perMinute, updated: t };
    b.tokens = Math.min(this.perMinute, b.tokens + ((t - b.updated) / 60_000) * this.perMinute);
    b.updated = t;
    this.buckets.set(key, b);
    if (b.tokens >= 1) {
      b.tokens -= 1;
      return 0;
    }
    return Math.ceil(((1 - b.tokens) / this.perMinute) * 60);
  }
}

/** Daily token quota per tenant (resets at UTC midnight). */
export class QuotaTracker {
  private used = new Map<string, { day: string; tokens: number; costUsd: number; requests: number }>();
  constructor(private readonly dailyTokens: number, private readonly now = () => new Date()) {}
  private day() {
    return this.now().toISOString().slice(0, 10);
  }
  private entry(tenant: string) {
    const day = this.day();
    let e = this.used.get(tenant);
    if (!e || e.day !== day) {
      e = { day, tokens: 0, costUsd: 0, requests: 0 };
      this.used.set(tenant, e);
    }
    return e;
  }
  remaining(tenant: string): number {
    return Math.max(0, this.dailyTokens - this.entry(tenant).tokens);
  }
  record(tenant: string, tokens: number, costUsd: number): void {
    const e = this.entry(tenant);
    e.tokens += tokens;
    e.costUsd += costUsd;
    e.requests++;
  }
  usage(tenant: string) {
    const e = this.entry(tenant);
    return { tenant, day: e.day, tokens: e.tokens, requests: e.requests, costUsd: Number(e.costUsd.toFixed(6)), remainingTokens: this.remaining(tenant) };
  }
}
