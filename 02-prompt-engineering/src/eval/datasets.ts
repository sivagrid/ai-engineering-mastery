import fs from "node:fs";
import { fileURLToPath } from "node:url";
import type { Example } from "../templates/few-shot.js";
import type { TicketVars } from "../templates/library.js";
import type { EvalCase } from "./harness.js";

const dataPath = (file: string) => fileURLToPath(new URL(`../../data/${file}`, import.meta.url));

export const loadTicketCases = (): EvalCase<TicketVars>[] => JSON.parse(fs.readFileSync(dataPath("tickets.eval.json"), "utf8"));
export const loadExamplePool = (): Example[] => JSON.parse(fs.readFileSync(dataPath("examples.pool.json"), "utf8"));
