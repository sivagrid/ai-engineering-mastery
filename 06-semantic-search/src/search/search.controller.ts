import { BadRequestException, Controller, Get, Inject, Param, Query } from "@nestjs/common";
import { z } from "zod";
import { SearchService } from "./search.service.js";

const SearchQuery = z.object({
  q: z.string().trim().min(1, "q is required").max(500),
  mode: z.enum(["bm25", "vector", "hybrid"]).default("hybrid"),
  k: z.coerce.number().int().min(1).max(50).default(5),
  tag: z.string().optional(),
});

@Controller()
export class SearchController {
  constructor(@Inject(SearchService) private readonly search: SearchService) {}

  @Get("health")
  health() {
    return { status: "ok", documents: this.search.size };
  }

  @Get("search")
  async query(@Query() raw: Record<string, string>) {
    const parsed = SearchQuery.safeParse(raw);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
    const { q, mode, k, tag } = parsed.data;
    const started = performance.now();
    const results = await this.search.search(q, mode, k, tag);
    return { query: q, mode, took_ms: Number((performance.now() - started).toFixed(2)), results };
  }

  @Get("documents/:id")
  document(@Param("id") id: string) {
    return this.search.get(id);
  }
}
