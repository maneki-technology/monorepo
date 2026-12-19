/** Marker that allows a flagged line: `// migration-compat: <why it is safe>`. */
export const ALLOW_MARKER = "migration-compat:";

const RULES: [RegExp, string][] = [
  [/\bDROP\s+TABLE\b/i, "drops a table"],
  [/\bDROP\s+COLUMN\b/i, "drops a column"],
  [/\bRENAME\s+(TO|COLUMN)\b/i, "renames a table or column"],
  [/\bDELETE\s+FROM\b/i, "deletes rows"],
];

export interface BreakingChange {
  line: string;
  reason: string;
}

/**
 * Problems in a unified diff of the migrations folder: added lines that the code already
 * deployed may not survive, and edits to a migration file that already existed, which
 * databases that ran it never pick up. A line is allowed when it, or the line just above
 * it, carries ALLOW_MARKER; an edited file is allowed when an added line in it does.
 */
export function findBreakingChanges(diff: string): BreakingChange[] {
  const found: BreakingChange[] = [];
  let previous = "";
  let file = "";
  let existing = false;
  let edited = false;
  let marked = false;
  const closeFile = () => {
    if (existing && edited && !marked) {
      found.push({ line: file, reason: "edits a migration that may already have run; add a new one instead" });
    }
  };
  for (const raw of diff.split("\n")) {
    if (raw.startsWith("--- ")) {
      closeFile();
      existing = raw !== "--- /dev/null";
      file = raw.replace(/^--- (a\/)?/, "");
      edited = marked = false;
      previous = "";
      continue;
    }
    if (raw.startsWith("+++") || raw.startsWith("@@")) {
      previous = "";
      continue;
    }
    const line = raw.slice(1);
    if (raw.startsWith("+") || raw.startsWith("-")) edited = true;
    if (raw.startsWith("+") && line.includes(ALLOW_MARKER)) marked = true;
    if (raw.startsWith("-")) continue;
    if (raw.startsWith("+") && !line.includes(ALLOW_MARKER) && !previous.includes(ALLOW_MARKER)) {
      for (const [pattern, reason] of RULES) {
        if (pattern.test(line)) found.push({ line: line.trim(), reason });
      }
    }
    previous = line;
  }
  closeFile();
  return found;
}
