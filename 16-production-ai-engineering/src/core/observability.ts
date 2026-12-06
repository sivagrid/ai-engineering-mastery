/** Minimal tracing + metrics (Prometheus text format). Swap for OpenTelemetry in production. */
export interface Span {
  name: string;
  start: number;
  durationMs: number;
  attrs: Record<string, string | number | boolean>;
}

export class Trace {
  readonly spans: Span[] = [];
  constructor(readonly requestId: string) {}
  async span<T>(name: string, fn: () => Promise<T>, attrs: Span["attrs"] = {}): Promise<T> {
    const start = performance.now();
    try {
      return await fn();
    } finally {
      this.spans.push({ name, start, durationMs: Math.round(performance.now() - start), attrs });
    }
  }
}

export class Metrics {
  private counters = new Map<string, number>();
  private latencies: number[] = [];
  inc(name: string, labels: Record<string, string> = {}, by = 1): void {
    const key = `${name}{${Object.entries(labels).map(([k, v]) => `${k}="${v}"`).join(",")}}`;
    this.counters.set(key, (this.counters.get(key) ?? 0) + by);
  }
  observeLatency(ms: number): void {
    this.latencies.push(ms);
    if (this.latencies.length > 10_000) this.latencies.shift();
  }
  percentile(p: number): number {
    if (!this.latencies.length) return 0;
    const s = [...this.latencies].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!;
  }
  render(): string {
    const lines = [...this.counters].map(([k, v]) => `${k.replace("{}", "")} ${v}`);
    lines.push(`gateway_latency_ms{quantile="0.5"} ${this.percentile(50)}`, `gateway_latency_ms{quantile="0.95"} ${this.percentile(95)}`);
    return lines.join("\n") + "\n";
  }
  get(name: string, labels: Record<string, string> = {}): number {
    return this.counters.get(`${name}{${Object.entries(labels).map(([k, v]) => `${k}="${v}"`).join(",")}}`) ?? 0;
  }
}

/** Structured JSON log line; never log prompts verbatim — callers pass redacted summaries. */
export function logEvent(event: string, fields: Record<string, unknown>): void {
  if (process.env.GATEWAY_LOG !== "off") process.stderr.write(JSON.stringify({ ts: new Date().toISOString(), event, ...fields }) + "\n");
}
