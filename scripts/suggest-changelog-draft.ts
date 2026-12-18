/**
 * Suggest draft changelog bullets from recent commits. Output is for humans
 * to edit into src/lib/changelog.ts — never publish this raw.
 *
 * Usage:
 *   npx tsx scripts/suggest-changelog-draft.ts
 *   npx tsx scripts/suggest-changelog-draft.ts --since 2026-12-01
 *   npx tsx scripts/suggest-changelog-draft.ts --days 14
 */
import { execFileSync } from "node:child_process";

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  if (i < 0) return undefined;
  return process.argv[i + 1];
}

const since =
  argValue("--since") ??
  (() => {
    const days = Number(argValue("--days") ?? "21");
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - (Number.isFinite(days) ? days : 21));
    return d.toISOString().slice(0, 10);
  })();

const raw = execFileSync(
  "git",
  ["log", `--since=${since}`, "--pretty=format:%ad%x09%s", "--date=short"],
  { encoding: "utf8" },
).trim();

const skip =
  /\b(fix|test|chore|refactor|wip|typo|lint|merge|deps?|ci|docs?:)\b/i;

const lines = raw
  .split("\n")
  .map((line) => line.trim())
  .filter(Boolean)
  .filter((line) => {
    const subject = line.split("\t")[1] ?? line;
    return !skip.test(subject);
  });

console.log(`# Draft suggestions since ${since}`);
console.log("# Edit these into src/lib/changelog.ts before publishing.\n");

if (lines.length === 0) {
  console.log("(no non-skipped commits in range)");
  process.exit(0);
}

for (const line of lines) {
  const [date, ...rest] = line.split("\t");
  const subject = rest.join("\t") || line;
  console.log(`- (${date}) ${subject}`);
}

console.log(
  `\n# ${lines.length} suggestion(s). Rewrite as customer-facing bullets.`,
);
