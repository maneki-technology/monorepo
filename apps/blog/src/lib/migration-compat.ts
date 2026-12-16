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
 * Lines added in a unified diff that the code already deployed may not survive.
 * A line is allowed when it, or the line just above it, carries ALLOW_MARKER.
 */
export function findBreakingChanges(diff: string): BreakingChange[] {
  const found: BreakingChange[] = [];
  let previous = "";
  for (const raw of diff.split("\n")) {
    if (raw.startsWith("+++") || raw.startsWith("---") || raw.startsWith("@@")) {
      previous = "";
      continue;
    }
    if (raw.startsWith("-")) continue;
    const line = raw.slice(1);
    if (raw.startsWith("+") && !line.includes(ALLOW_MARKER) && !previous.includes(ALLOW_MARKER)) {
      for (const [pattern, reason] of RULES) {
        if (pattern.test(line)) found.push({ line: line.trim(), reason });
      }
    }
    previous = line;
  }
  return found;
}
