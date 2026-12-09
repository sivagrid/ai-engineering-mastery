import type { UseCase } from "../schemas.js";

export interface RankedUseCase {
  useCase: UseCase;
  total: number;
  vetoed: boolean;
  vetoReasons: string[];
  rank?: number;
}

/**
 * Book 13 rubric: sum five 1–5 scores; veto anything scoring 1 on feasibility (can't build it)
 * or verifiability (can't prove it works). Vetoed candidates sort last regardless of total.
 */
export function rankUseCases(useCases: UseCase[]): RankedUseCase[] {
  const scored = useCases.map((useCase) => {
    const s = useCase.scores;
    const vetoReasons = [
      ...(s.feasibility === 1 ? ["feasibility = 1: the data or capability doesn't exist"] : []),
      ...(s.verifiability === 1 ? ["verifiability = 1: results can't be checked"] : []),
    ];
    return { useCase, total: s.value + s.feasibility + s.verifiability + s.errorTolerance + s.timeToValue, vetoed: vetoReasons.length > 0, vetoReasons };
  });
  scored.sort((a, b) => Number(a.vetoed) - Number(b.vetoed) || b.total - a.total || b.useCase.scores.verifiability - a.useCase.scores.verifiability);
  let rank = 0;
  return scored.map((r) => (r.vetoed ? r : { ...r, rank: ++rank }));
}

export function rankingMarkdown(ranked: RankedUseCase[]): string {
  const rows = ranked.map((r) => {
    const s = r.useCase.scores;
    const decision = r.vetoed ? `Veto: ${r.vetoReasons.join("; ")}` : r.rank === 1 ? "**Build first**" : `Rank ${r.rank}`;
    return `| ${r.useCase.name} | ${s.value} | ${s.feasibility} | ${s.verifiability} | ${s.errorTolerance} | ${s.timeToValue} | ${r.total} | ${decision} |`;
  });
  const winner = ranked.find((r) => r.rank === 1);
  return [
    "# Use-Case Ranking",
    "",
    "| Candidate | Value | Feasibility | Verifiability | Error tolerance | Time to value | Total | Decision |",
    "|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
    winner ? `**Recommendation:** start with "${winner.useCase.name}" (${winner.total}/25). ${winner.useCase.notes}` : "**Recommendation:** no viable candidate; revisit discovery.",
    "",
  ].join("\n");
}
