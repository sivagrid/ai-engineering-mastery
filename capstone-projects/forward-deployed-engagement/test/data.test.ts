import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseCsv, parseCsvRecords } from "../src/data/csv.js";
import { ingest, normaliseDate, parseFrontMatter } from "../src/data/ingest.js";
import { assertNoPii, EgressBlockedError, findPii, redact } from "../src/data/pii.js";

const DATA = path.resolve(import.meta.dirname, "../data");

describe("PII redaction", () => {
  it("redacts emails, account numbers and international and local phone numbers", () => {
    const r = redact("Mail ana.silva@example.com or call +44 20 7946 0958 / +65 6123 4567 / 090-1234-5678, account ACCT-448812.");
    expect(r.text).toBe("Mail [EMAIL] or call [PHONE] / [PHONE] / [PHONE], account [ACCOUNT].");
    expect(r.counts).toEqual({ EMAIL: 1, ACCOUNT: 1, PHONE: 3 });
  });

  it("does not treat dates, amounts or document codes as phone numbers", () => {
    const text = "Filed 2026-03-04, claim over 10000 EUR, needs UN38.3 and 15 USD per pallet.";
    expect(findPii(text)).toEqual([]);
    expect(redact(text).text).toBe(text);
  });

  it("assertNoPii blocks outbound text containing PII", () => {
    expect(() => assertNoPii("contact j.okafor@example.net")).toThrow(EgressBlockedError);
    expect(() => assertNoPii("contact [EMAIL]")).not.toThrow();
  });
});

describe("CSV parsing", () => {
  it("handles quoted commas, doubled quotes and embedded newlines", () => {
    expect(parseCsv('a,b\n"x, y","he said ""hi""\nline 2"\n')).toEqual([["a", "b"], ["x, y", 'he said "hi"\nline 2']]);
  });

  it("skips blank lines and reports rows with the wrong column count", () => {
    const { records, malformed } = parseCsvRecords("id,v\n1,a\n\n2\n3,c\n");
    expect(records).toEqual([{ id: "1", v: "a" }, { id: "3", v: "c" }]);
    expect(malformed).toEqual([4]);
  });

  it("rejects an unterminated quote instead of silently merging rows", () => {
    expect(() => parseCsv('a\n"broken')).toThrow(/Unterminated/);
  });
});

describe("normaliseDate", () => {
  it.each([
    ["2026-03-04", "2026-03-04"],
    ["04/03/2026", "2026-03-04"],
    ["March 6 2026", "2026-03-06"],
    ["", null],
    ["soon", null],
  ])("%s -> %s", (raw, expected) => expect(normaliseDate(raw)).toBe(expected));
});

describe("ingestion of the Harborline data", () => {
  const { chunks, report } = ingest(DATA);

  it("parses front matter including group lists", () => {
    expect(parseFrontMatter("---\nid: x\ngroups: [a, b]\n---\n# T").meta).toEqual({ id: "x", groups: ["a", "b"] });
  });

  it("keeps the newest policy per topic and reports the superseded one for the content owner", () => {
    expect(report.policiesSuperseded).toEqual([{ docId: "claims-2025", supersededBy: "claims", topic: "claims-deadline" }]);
    expect(chunks.some((c) => c.docId === "claims-2025")).toBe(false);
    expect(chunks.find((c) => c.id === "claims#filing-deadline")?.text).toContain("21 days");
  });

  it("cleans the ticket export: duplicates, empty rows, dates", () => {
    expect(report.ticketsRead).toBe(8);
    expect(report.duplicatesRemoved).toBe(1);
    expect(report.skipped).toEqual([{ row: "T-1006", reason: "missing id, body or resolution" }]);
    expect(report.ticketsIndexed).toBe(6);
    expect(report.datesNormalised).toBe(2);
  });

  it("redacts PII before indexing: no chunk contains an email, phone or account number", () => {
    expect(report.redactions).toEqual({ EMAIL: 7, ACCOUNT: 2, PHONE: 3 });
    for (const c of chunks) expect(findPii(c.text), c.id).toEqual([]);
  });

  it("assigns permissions: regional escalation policies and tickets are restricted to their region", () => {
    expect(chunks.filter((c) => c.docId === "escalation-emea").every((c) => c.allowedGroups.join() === "support-emea")).toBe(true);
    expect(chunks.find((c) => c.docId === "ticket-T-1002")?.allowedGroups).toEqual(["support-apac"]);
  });
});
