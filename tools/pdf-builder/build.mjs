#!/usr/bin/env node
/**
 * Markdown -> PDF book builder.
 *
 * Pipeline:
 *   docs/books/<NN-slug>/book.json + *.md (sorted by filename)
 *     -> marked (GFM) + highlight.js + Mermaid (rendered in headless Chrome)
 *     -> pass 1: render PDF, locate the page of every chapter/section heading
 *     -> pass 2: re-render with real page numbers in the table of contents
 *     -> docs/pdf/<output>.pdf  (searchable text, bookmarks/outline, page numbers)
 *
 * Usage:
 *   node build.mjs                 # build every book
 *   node build.mjs 01 05           # build books whose folder starts with 01 or 05
 *
 * Requires a local Chrome/Edge. Override the path with CHROME_PATH.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";
import hljs from "highlight.js";
import puppeteer from "puppeteer-core";
import { PDFParse } from "pdf-parse";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");
const booksDir = path.join(repoRoot, "docs", "books");
const pdfDir = path.join(repoRoot, "docs", "pdf");
const mermaidJs = path.join(path.dirname(require.resolve("mermaid/package.json")), "dist", "mermaid.min.js");
const css = fs.readFileSync(path.join(here, "book.css"), "utf8");
const hljsCss = fs.readFileSync(
  path.join(path.dirname(require.resolve("highlight.js/package.json")), "styles", "github.css"),
  "utf8",
);

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error("Chrome not found. Set CHROME_PATH to a Chrome/Chromium/Edge binary.");
  return found;
}

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

/** Convert one book's markdown into HTML body + heading list. */
function renderMarkdown(markdown) {
  const headings = [];
  const used = new Map();
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens);
        const plain = text.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
        let id = slugify(plain) || "h";
        const n = used.get(id) ?? 0;
        used.set(id, n + 1);
        if (n) id = `${id}-${n}`;
        if (depth <= 2) headings.push({ depth, text: plain, id });
        const cls = depth === 1 ? ' class="chapter"' : "";
        return `<h${depth} id="${id}"${cls}>${text}</h${depth}>\n`;
      },
      code({ text, lang }) {
        const language = (lang || "").trim().split(/\s+/)[0];
        if (language === "mermaid") return `<pre class="mermaid">${escapeHtml(text)}</pre>\n`;
        const highlighted =
          language && hljs.getLanguage(language)
            ? hljs.highlight(text, { language }).value
            : escapeHtml(text);
        const label = language ? `<span class="lang">${escapeHtml(language)}</span>` : "";
        return `<pre class="code">${label}<code class="hljs">${highlighted}</code></pre>\n`;
      },
    },
  });
  const html = marked.parse(markdown);
  return { html, headings };
}

function tocHtml(headings, pages) {
  const rows = headings
    .map((h, i) => {
      const page = pages?.[i] ?? "000";
      return `<li class="toc-l${h.depth}"><a href="#${h.id}"><span class="t">${escapeHtml(
        h.text,
      )}</span><span class="dots"></span><span class="p">${page}</span></a></li>`;
    })
    .join("\n");
  return `<section class="toc"><h1 class="toc-title">Table of Contents</h1><ul>${rows}</ul></section>`;
}

function pageHtml(meta, body, toc) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${escapeHtml(meta.title)}</title>
<style>${hljsCss}</style><style>${css}</style></head>
<body>
<section class="cover">
  <div class="series">AI Engineering Mastery &middot; Book ${escapeHtml(meta.number)}</div>
  <h1 class="cover-title">${escapeHtml(meta.title)}</h1>
  <div class="cover-subtitle">${escapeHtml(meta.subtitle ?? "")}</div>
  <div class="cover-meta">Edition ${escapeHtml(meta.edition ?? "1.0")} &middot; Last verified ${escapeHtml(
    meta.lastVerified,
  )}</div>
  <div class="cover-foot">Source: docs/books/${escapeHtml(meta.folder)} &middot; Generated from Markdown</div>
</section>
${toc}
<main>${body}</main>
</body></html>`;
}

async function renderPdf(browser, html, outFile, meta) {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: "load", timeout: 120000 });
  const hasMermaid = await page.$("pre.mermaid");
  if (hasMermaid) {
    await page.addScriptTag({ path: mermaidJs });
    const errors = await page.evaluate(async () => {
      // eslint-disable-next-line no-undef
      mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "strict", flowchart: { htmlLabels: false } });
      const failures = [];
      for (const el of document.querySelectorAll("pre.mermaid")) {
        try {
          // eslint-disable-next-line no-undef
          await mermaid.run({ nodes: [el] });
        } catch (e) {
          failures.push(String(e?.message ?? e).slice(0, 200));
          el.classList.add("mermaid-error");
        }
      }
      return failures;
    });
    if (errors.length) console.warn(`  ! ${errors.length} mermaid diagram(s) failed:\n    ${errors.join("\n    ")}`);
  }
  await page.pdf({
    path: outFile,
    format: "A4",
    printBackground: true,
    displayHeaderFooter: true,
    outline: true,
    tagged: true,
    margin: { top: "22mm", bottom: "20mm", left: "18mm", right: "18mm" },
    headerTemplate: `<div style="font-size:8px;width:100%;padding:0 18mm;color:#888;font-family:Segoe UI,Arial;display:flex;justify-content:space-between"><span>AI Engineering Mastery</span><span>${escapeHtml(
      `Book ${meta.number}: ${meta.title}`,
    )}</span></div>`,
    footerTemplate: `<div style="font-size:8px;width:100%;text-align:center;color:#888;font-family:Segoe UI,Arial">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>`,
    timeout: 300000,
  });
  await page.close();
}

// Strip punctuation BEFORE collapsing whitespace: inline code in headings renders as "( pg )" in PDF text.
const norm = (s) => s.replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

/** Find the page number for each heading by scanning the rendered PDF text in order. */
async function locateHeadings(pdfFile, headings) {
  const parser = new PDFParse({ data: fs.readFileSync(pdfFile) });
  const result = await parser.getText();
  await parser.destroy?.();
  const pages = result.pages.map((p) => norm(p.text));
  // Skip cover + TOC pages: start after the last page containing "table of contents".
  let cursor = 0;
  pages.forEach((t, i) => {
    if (t.includes("table of contents")) cursor = i + 1;
  });
  // TOC may span several pages; advance past pages that look like TOC continuation.
  const firstHeading = norm(headings[0]?.text ?? "");
  while (cursor < pages.length && !pages[cursor].includes(firstHeading)) cursor++;
  const out = [];
  for (const h of headings) {
    const needle = norm(h.text).slice(0, 60);
    let i = cursor;
    while (i < pages.length && !pages[i].includes(needle)) i++;
    if (i < pages.length) {
      out.push(i + 1);
      cursor = i;
    } else out.push("-");
  }
  return { pageNumbers: out, totalPages: pages.length, text: result.text };
}

async function buildBook(browser, folder) {
  const dir = path.join(booksDir, folder);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, "book.json"), "utf8"));
  meta.folder = folder;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort();
  if (!files.length) throw new Error(`${folder}: no markdown files`);
  const markdown = files.map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n\n");
  const { html, headings } = renderMarkdown(markdown);
  const out = path.join(pdfDir, meta.output);
  console.log(`- ${folder}: ${files.length} file(s), ${headings.length} TOC entries`);

  await renderPdf(browser, pageHtml(meta, html, tocHtml(headings)), out, meta); // pass 1
  const located = await locateHeadings(out, headings);
  await renderPdf(browser, pageHtml(meta, html, tocHtml(headings, located.pageNumbers)), out, meta); // pass 2
  const missing = located.pageNumbers.filter((p) => p === "-").length;
  if (missing) console.warn(`  ! unlocated TOC entries: ${headings.filter((_, i) => located.pageNumbers[i] === "-").map((h) => JSON.stringify(h.text)).join(", ")}`);
  const words = markdown.split(/\s+/).length;
  const sizeKb = Math.round(fs.statSync(out).size / 1024);
  console.log(`  -> ${path.relative(repoRoot, out)} (${located.totalPages} pages, ~${words} words, ${sizeKb} KB${missing ? `, ${missing} TOC entries unlocated` : ""})`);
  return { folder, output: meta.output, pages: located.totalPages, words, missing };
}

async function main() {
  const filters = process.argv.slice(2);
  fs.mkdirSync(pdfDir, { recursive: true });
  const folders = fs
    .readdirSync(booksDir)
    .filter((f) => fs.existsSync(path.join(booksDir, f, "book.json")))
    .filter((f) => !filters.length || filters.some((x) => f.startsWith(x)))
    .sort();
  if (!folders.length) throw new Error("No books matched.");
  const browser = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: ["--no-sandbox"] });
  const results = [];
  try {
    for (const f of folders) results.push(await buildBook(browser, f));
  } finally {
    await browser.close();
  }
  const reportFile = path.join(pdfDir, "build-report.json");
  const previous = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, "utf8")).results ?? [] : [];
  const merged = [...previous.filter((p) => !results.some((r) => r.folder === p.folder)), ...results].sort((a, b) =>
    a.folder.localeCompare(b.folder),
  );
  fs.writeFileSync(reportFile, JSON.stringify({ builtAt: new Date().toISOString(), results: merged }, null, 2) + "\n");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
