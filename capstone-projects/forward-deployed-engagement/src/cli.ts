import fs from "node:fs";
import path from "node:path";
import { loadConfig, loadEngagement } from "./config.js";
import { ingestionReportText } from "./data/ingest.js";
import { rankingMarkdown, rankUseCases } from "./discovery/scoring.js";
import { createEngagement } from "./engagement.js";
import { checkFit, fitMarkdown } from "./platform/feature-fit.js";
import { acceptanceMarkdown, runbookMarkdown } from "./reports/report.js";
import { Platform } from "./schemas.js";

const USAGE = `Usage: tsx src/cli.ts <command>
  scope                      Rank candidate use cases (engagement/use-cases.json)
  fit [platform...]          Check required features against platforms (default: brief's platform + alternatives)
  ingest                     Ingest policies + ticket export, print the ingestion report
  ask <user> <question...>   Ask the copilot as a user from engagement/users.json (emea-agent, apac-agent)
  eval                       Run the golden set against the success criteria (exit 1 if an offline criterion fails)
  report                     Write acceptance report + handoff runbook to RUNS_DIR`;

function write(dir: string, name: string, content: string) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  fs.writeFileSync(file, content);
  return file;
}

async function main(argv: string[]) {
  const [command, ...args] = argv;
  const cfg = loadConfig();

  switch (command) {
    case "scope": {
      const { useCases } = loadEngagement(cfg.engagementDir);
      const md = rankingMarkdown(rankUseCases(useCases));
      console.log(md);
      console.log(`Written: ${write(cfg.runsDir, "use-case-ranking.md", md)}`);
      return 0;
    }
    case "fit": {
      const { brief } = loadEngagement(cfg.engagementDir);
      const platforms = args.length ? args.map((a) => Platform.parse(a)) : [brief.constraints.platform, ...brief.constraints.alternativePlatforms];
      const results = platforms.map((p) => checkFit(brief.requiredFeatures, p));
      console.log(fitMarkdown(results, cfg.anthropicModel));
      return results.every((r) => r.fits) ? 0 : 1;
    }
    case "ingest": {
      const e = createEngagement(cfg);
      console.log(ingestionReportText(e.ingestion));
      return 0;
    }
    case "ask": {
      const [userId, ...words] = args;
      const e = createEngagement(cfg);
      const user = userId ? e.engagement.users[userId] : undefined;
      if (!user || !words.length) throw new Error(`Usage: ask <${Object.keys(e.engagement.users).join("|")}> <question>`);
      const a = await e.copilot.ask(words.join(" "), user);
      console.log(a.answer);
      console.log(`\nsources: ${a.sources.map((s) => `${s.id} (${s.score})`).join(", ") || "none"}${a.abstained ? ` · abstained: ${a.abstainReason}` : ""} · ${a.latencyMs} ms`);
      return 0;
    }
    case "eval":
    case "report": {
      const e = createEngagement(cfg);
      const result = await e.acceptance();
      const date = new Date().toISOString().slice(0, 10);
      const md = acceptanceMarkdown(result, date);
      console.log(md);
      if (command === "report") {
        console.log(`Written: ${write(cfg.runsDir, "acceptance-report.md", md)}`);
        console.log(`Written: ${write(cfg.runsDir, "handoff-runbook.md", runbookMarkdown(e.engagement, e.fit(), result, e.ingestion, cfg.anthropicModel))}`);
        console.log(`Written: ${write(cfg.runsDir, "use-case-ranking.md", rankingMarkdown(rankUseCases(e.engagement.useCases)))}`);
      }
      return result.allOfflinePass ? 0 : 1;
    }
    default:
      console.log(USAGE);
      return command ? 1 : 0;
  }
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  },
);
