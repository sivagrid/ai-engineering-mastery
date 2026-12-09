/** RFC 4180-style CSV parser: quoted fields may contain commas, doubled quotes ("") and newlines. */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const text = input.replace(/\r\n?/g, "\n");

  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (inQuotes) throw new Error("Unterminated quoted field in CSV");
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** Parse with a header row into records; returns rows whose column count doesn't match separately. */
export function parseCsvRecords(input: string): { records: Record<string, string>[]; malformed: number[] } {
  const [header, ...rows] = parseCsv(input);
  if (!header) return { records: [], malformed: [] };
  const records: Record<string, string>[] = [];
  const malformed: number[] = [];
  rows.forEach((r, i) => {
    if (r.length === 1 && r[0] === "") return; // blank line
    if (r.length !== header.length) { malformed.push(i + 2); return; }
    records.push(Object.fromEntries(header.map((h, j) => [h.trim(), (r[j] ?? "").trim()])));
  });
  return { records, malformed };
}
