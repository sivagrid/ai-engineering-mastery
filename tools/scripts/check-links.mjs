#!/usr/bin/env node
/**
 * Checks every http(s) URL in Markdown files under the given paths (default: docs/books, claude-toolkit).
 * Usage: node tools/scripts/check-links.mjs [path ...]
 * Prints broken links (HTTP >= 400 or network error). Exit 1 if any are broken.
 */
import fs from "node:fs";
import path from "node:path";

const roots = process.argv.slice(2).length ? process.argv.slice(2) : ["docs/books", "claude-toolkit"];
const files = [];
const walk = (p) => {
  if (!fs.existsSync(p)) return;
  const st = fs.statSync(p);
  if (st.isDirectory()) for (const f of fs.readdirSync(p)) { if (f !== "node_modules") walk(path.join(p, f)); }
  else if (p.endsWith(".md")) files.push(p);
};
roots.forEach(walk);

const urls = new Map();
for (const f of files) {
  for (const m of fs.readFileSync(f, "utf8").matchAll(/https?:\/\/[^\s)<>"'`\]|]+/g)) {
    const u = m[0].replace(/[.,;:]+$/, "");
    if (/example\.(com|org)|localhost|127\.0\.0\.1|\$\{/.test(u)) continue;
    if (!urls.has(u)) urls.set(u, new Set());
    urls.get(u).add(f);
  }
}

// Some doc sites answer 200 for missing pages ("soft 404"); detect them by page title.
const SOFT_404_TITLES = [/^Documentation \| Claude Platform$/i, /page not found/i, /^404/];
async function softCheck(u) {
  try {
    const res = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(20000), headers: { "user-agent": "link-checker/1.0" } });
    if (res.status >= 400) return res.status;
    const title = ((await res.text()).match(/<title>([^<]*)/i)?.[1] ?? "").trim();
    return SOFT_404_TITLES.some((re) => re.test(title)) ? `SOFT-404 (${title})` : res.status;
  } catch (e) { return `ERR ${e.cause?.code ?? e.name}`; }
}

async function check(u) {
  if (/^https:\/\/(platform|code|docs)\.claude\.com|docs\.anthropic\.com/.test(u)) return softCheck(u);
  for (const method of ["HEAD", "GET"]) {
    try {
      const res = await fetch(u, { method, redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "user-agent": "link-checker/1.0" } });
      if (res.status < 400 || res.status === 429) return res.status;
      if (method === "GET") return res.status;
    } catch (e) {
      if (method === "GET") return `ERR ${e.cause?.code ?? e.name}`;
    }
  }
}

const list = [...urls.keys()];
const broken = [];
let i = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (i < list.length) {
    const u = list[i++];
    const status = await check(u);
    if (typeof status !== "number" || (status >= 400 && status !== 429 && status !== 403)) broken.push({ url: u, status, files: [...urls.get(u)].join(", ") });
  }
}));
console.log(`Checked ${list.length} unique URLs in ${files.length} files.`);
if (broken.length) { console.table(broken); process.exit(1); }
console.log("No broken links.");
