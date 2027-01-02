// What a commit's subject must look like, and the command line the
// commit-msg hook and CI check subjects with, at the end.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** The longest commit subject the hook and CI accept. CLAUDE.md and CONTRIBUTING quote it. */
export const maxSubjectLength = 72;

/** Imperative verbs that happen to end in "ed" or "ing". */
const imperativeExceptions = new Set([
  "Bring",
  "Embed",
  "Exceed",
  "Feed",
  "Need",
  "Ping",
  "Proceed",
  "Seed",
  "Shed",
  "Speed",
  "String",
  "Succeed",
]);

/** A commit message's subject: its first line that isn't blank or a git comment. */
export function subjectOf(message: string): string | undefined {
  return message
    .split("\n")
    .find((line) => !line.startsWith("#") && line.trim() !== "")
    ?.trimEnd();
}

/**
 * Lists what's wrong with a commit message's subject. The commit-msg hook and
 * CI both check with it, through the command line below.
 */
export function subjectProblems(message: string): string[] {
  const subject = subjectOf(message);
  if (subject === undefined) return ["The message has no subject."];

  const problems: string[] = [];
  if (subject.length > maxSubjectLength) {
    problems.push(
      `The subject is ${String(subject.length)} characters; keep it to ${String(maxSubjectLength)}.`,
    );
  }
  if (subject.endsWith(".")) problems.push("The subject ends with a period.");
  if (!/^[A-Z]/.test(subject)) {
    problems.push("The subject starts with a capital letter.");
  }
  const firstWord = subject.split(/\s/, 1)[0] ?? "";
  if (/(ed|ing)$/i.test(firstWord) && !imperativeExceptions.has(firstWord)) {
    problems.push(
      `The subject starts with an imperative verb ("Add", not "Added" or "Adding").`,
    );
  }
  return problems;
}

// The command line. The commit-msg hook passes the message file git wrote:
//   node tooling/repo-checks/src/commit-subject.ts <message-file>
// A merge being committed passes, since git names its subject.
// CI passes a pull request's commits, and merge commits are skipped:
//   node tooling/repo-checks/src/commit-subject.ts --range <base>..<head>
// commit-subject.test.ts runs it as a child process, which coverage can't
// see.
/* v8 ignore start */
interface Message {
  /** How the report names the commit. */
  label: string;
  text: string;
}

function messagesInRange(range: string): Message[] {
  const log = execFileSync(
    "git",
    ["log", "--no-merges", "--reverse", "-z", "--format=%h%n%B", range],
    { encoding: "utf8" },
  );
  return log
    .split("\0")
    .filter((entry) => entry !== "")
    .map((entry) => {
      const [hash = "", ...body] = entry.split("\n");
      const text = body.join("\n");
      return { label: `Commit ${hash} "${subjectOf(text) ?? ""}"`, text };
    });
}

/** Whether the commit being made concludes a merge, which the range check skips too. */
function committingMerge(): boolean {
  const merging = spawnSync("git", [
    "rev-parse",
    "-q",
    "--verify",
    "MERGE_HEAD",
  ]);
  return merging.status === 0;
}

function messageInFile(path: string): Message[] {
  if (committingMerge()) return [];
  const text = readFileSync(path, "utf8");
  return [{ label: `Commit subject "${subjectOf(text) ?? ""}"`, text }];
}

if (import.meta.main) {
  const [first, second] = process.argv.slice(2);
  if (first === undefined || (first === "--range" && second === undefined)) {
    console.error(
      "Usage: commit-subject.ts <message-file> | --range <base>..<head>",
    );
    process.exit(2);
  }
  const messages =
    first === "--range" && second !== undefined
      ? messagesInRange(second)
      : messageInFile(first);

  let failed = false;
  for (const { label, text } of messages) {
    const problems = subjectProblems(text);
    if (problems.length === 0) continue;
    failed = true;
    console.error(`${label}:`);
    for (const problem of problems) console.error(`  ${problem}`);
  }
  if (failed) process.exit(1);
}
/* v8 ignore stop */
