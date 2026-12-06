#!/usr/bin/env node
/**
 * Validates generated PDFs:
 *  - every book folder with book.json has a PDF in docs/pdf
 *  - the PDF is newer than its Markdown sources
 *  - it has a Table of Contents and page numbers
 *  - every chapter (H1) heading appears in the searchable text
 *  - minimum size (pages) so empty/placeholder books fail
 * Exit code 1 on any failure.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFParse } from "pdf-parse";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");
const booksDir = path.join(repoRoot, "docs", "books");
const pdfDir = path.join(repoRoot, "docs", "pdf");
const MIN_PAGES = Number(process.env.MIN_PAGES ?? 25);
const norm = (s) => s.replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

let failures = 0;
const rows = [];
for (const folder of fs.readdirSync(booksDir).sort()) {
  const metaFile = path.join(booksDir, folder, "book.json");
  if (!fs.existsSync(metaFile)) continue;
  const meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
  const pdf = path.join(pdfDir, meta.output);
  const problems = [];
  const mdFiles = fs.readdirSync(path.join(booksDir, folder)).filter((f) => f.endsWith(".md"));
  const markdown = mdFiles.map((f) => fs.readFileSync(path.join(booksDir, folder, f), "utf8")).join("\n");
  const chapters = [...markdown.matchAll(/^# (.+)$/gm)].map((m) => m[1].replace(/[`*_]/g, ""));
  let pages = 0;
  if (!fs.existsSync(pdf)) problems.push("PDF missing");
  else {
    const newestMd = Math.max(...mdFiles.map((f) => fs.statSync(path.join(booksDir, folder, f)).mtimeMs));
    if (fs.statSync(pdf).mtimeMs < newestMd) problems.push("PDF older than Markdown source (rebuild)");
    const parser = new PDFParse({ data: fs.readFileSync(pdf) });
    const result = await parser.getText();
    await parser.destroy?.();
    pages = result.pages.length;
    const text = norm(result.text);
    if (!text.includes("table of contents")) problems.push("no table of contents");
    if (!/page 2 of \d+/.test(text)) problems.push("no page numbers");
    if (pages < MIN_PAGES) problems.push(`only ${pages} pages (< ${MIN_PAGES})`);
    for (const c of chapters) if (!text.includes(norm(c).slice(0, 50))) problems.push(`chapter not found: ${c}`);
  }
  if (problems.length) failures++;
  rows.push({ book: folder, pages, chapters: chapters.length, status: problems.length ? `FAIL: ${problems.join("; ")}` : "OK" });
}
console.table(rows);
if (!rows.length) {
  console.error("No books found.");
  process.exit(1);
}
process.exit(failures ? 1 : 0);
