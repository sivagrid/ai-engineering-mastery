/** Minimal unified-diff parser: which new-file lines were added or changed, per file. */
export interface FileChange {
  file: string;
  addedLines: Set<number>;
  addedText: string[];
}

export function parseUnifiedDiff(diff: string): FileChange[] {
  const files: FileChange[] = [];
  let current: FileChange | undefined;
  let newLine = 0;
  for (const raw of diff.split(/\r?\n/)) {
    if (raw.startsWith("+++ ")) {
      const name = raw.slice(4).trim().replace(/^b\//, "");
      current = name === "/dev/null" ? undefined : { file: name, addedLines: new Set(), addedText: [] };
      if (current) files.push(current);
      continue;
    }
    const hunk = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      newLine = Number(hunk[1]);
      continue;
    }
    if (!current || raw.startsWith("--- ") || raw.startsWith("diff ") || raw.startsWith("index ")) continue;
    if (raw.startsWith("+")) {
      current.addedLines.add(newLine);
      current.addedText.push(raw.slice(1));
      newLine++;
    } else if (raw.startsWith("-")) {
      // removed line: does not advance the new-file counter
    } else {
      newLine++;
    }
  }
  return files;
}
