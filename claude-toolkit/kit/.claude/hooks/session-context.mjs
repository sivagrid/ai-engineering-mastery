#!/usr/bin/env node
/** SessionStart — plain stdout is added to Claude's context: current branch, dirty files, recent commits. */
import { execSync } from "node:child_process";

const run = (cmd) => {
  try {
    return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};
const branch = run("git rev-parse --abbrev-ref HEAD") || "(not a git repo)";
const status = run("git status --porcelain").split("\n").filter(Boolean).slice(0, 15);
const log = run("git log --oneline -5");
process.stdout.write(
  [`Git branch: ${branch}`, `Uncommitted files: ${status.length ? "\n  " + status.join("\n  ") : "none"}`, `Recent commits:\n  ${(log || "none").split("\n").join("\n  ")}`].join("\n") + "\n",
);
