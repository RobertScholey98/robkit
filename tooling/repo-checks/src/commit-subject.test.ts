import { execFileSync, spawnSync } from "node:child_process";
import { glob, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { maxSubjectLength, subjectProblems } from "./commit-subject.ts";
import { repoRoot } from "./doc-examples.ts";

describe("subjectProblems", () => {
  it.each([
    "Fail lint on a suppression without a reason",
    "Add CODEOWNERS",
    "Embed the theme in the hub",
    "Bring the guard's errors in line",
    "A".padEnd(72, "a"),
  ])("accepts %j", (subject) => {
    expect(subjectProblems(subject)).toEqual([]);
  });

  it("checks only the first line of a message", () => {
    expect(
      subjectProblems("Add the gate job\n\nIt checks every job's result.\n"),
    ).toEqual([]);
  });

  it("skips the comment lines git puts in the message file", () => {
    expect(
      subjectProblems(
        "# Please enter the commit message.\n\nAdd the gate job\n# On branch x\n",
      ),
    ).toEqual([]);
  });

  it("refuses a subject over 72 characters", () => {
    expect(subjectProblems("A".padEnd(73, "a"))).toEqual([
      "The subject is 73 characters; keep it to 72.",
    ]);
  });

  it("refuses a trailing period", () => {
    expect(subjectProblems("Add the gate job.")).toEqual([
      "The subject ends with a period.",
    ]);
  });

  it("refuses a subject that doesn't start with a capital letter", () => {
    expect(subjectProblems("add the gate job")).toEqual([
      "The subject starts with a capital letter.",
    ]);
  });

  it.each(["Added the gate job", "Adding the gate job"])(
    "refuses a first word that isn't imperative: %j",
    (subject) => {
      expect(subjectProblems(subject)).toEqual([
        `The subject starts with an imperative verb ("Add", not "Added" or "Adding").`,
      ]);
    },
  );

  it("refuses an empty message", () => {
    expect(subjectProblems("# only a comment\n\n")).toEqual([
      "The message has no subject.",
    ]);
  });

  it("lists every problem at once", () => {
    expect(subjectProblems("fixed it.")).toEqual([
      "The subject ends with a period.",
      "The subject starts with a capital letter.",
      `The subject starts with an imperative verb ("Add", not "Added" or "Adding").`,
    ]);
  });
});

describe("maxSubjectLength", () => {
  it("is the number every doc quotes for a subject", async () => {
    const quotes: string[] = [];
    for await (const file of glob(["*.md", "docs/**/*.md"], {
      cwd: repoRoot,
    })) {
      const text = await readFile(join(repoRoot, file), "utf8");
      for (const line of text.split("\n")) {
        if (!/subject/i.test(line)) continue;
        for (const [, length] of line.matchAll(/(\d+) characters/g)) {
          quotes.push(`${file.replaceAll("\\", "/")}: ${String(length)}`);
        }
      }
    }

    expect(quotes.sort()).toEqual([
      `CLAUDE.md: ${String(maxSubjectLength)}`,
      `CONTRIBUTING.md: ${String(maxSubjectLength)}`,
      `CONTRIBUTING.md: ${String(maxSubjectLength)}`,
    ]);
  });
});

// The command line, run as the commit-msg hook and CI run it.
const script = join(import.meta.dirname, "commit-subject.ts");

describe("commit-subject.ts", () => {
  let repo: string;

  function git(...args: string[]): string {
    return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  }

  function commit(subject: string): string {
    git("commit", "--allow-empty", "--no-verify", "-q", "-m", subject);
    return git("rev-parse", "--short", "HEAD");
  }

  function check(...args: string[]) {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [script, ...args],
      { cwd: repo, encoding: "utf8" },
    );
    return { status, output: stdout + stderr };
  }

  beforeEach(async () => {
    repo = await mkdtemp(join(tmpdir(), "commit-subjects-"));
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.com");
    commit("Start");
  });

  afterEach(async () => {
    await rm(repo, { recursive: true, force: true });
  });

  it("passes a message file whose subject is fine", async () => {
    await writeFile(join(repo, "MSG"), "Add the gate job\n\n# a comment\n");

    expect(check("MSG")).toEqual({ status: 0, output: "" });
  });

  it("fails a message file whose subject breaks a rule", async () => {
    await writeFile(join(repo, "MSG"), "added the gate job.\n");

    expect(check("MSG")).toEqual({
      status: 1,
      output: [
        'Commit subject "added the gate job.":',
        "  The subject ends with a period.",
        "  The subject starts with a capital letter.",
        '  The subject starts with an imperative verb ("Add", not "Added" or "Adding").',
        "",
      ].join("\n"),
    });
  });

  it("passes the message file of a merge being committed, as CI skips merges", async () => {
    git("checkout", "-q", "-b", "side");
    commit("Add a thing");
    git("checkout", "-q", "main");
    commit("Add another thing");
    // A conflicted merge stops before its commit, with MERGE_HEAD set, and
    // git runs the commit-msg hook when the merge is committed.
    git("merge", "-q", "--no-ff", "--no-commit", "side");
    const message =
      "Merge remote-tracking branch 'origin/46-guardrails-for-contributors' into 47-round-1\n";
    await writeFile(join(repo, "MSG"), message);

    expect(check("MSG")).toEqual({ status: 0, output: "" });
  });

  it("checks every commit in a range and skips merge commits", () => {
    const base = git("rev-parse", "HEAD");
    git("checkout", "-q", "-b", "side");
    commit("Add a thing");
    const bad = commit("Fixing a thing");
    git("checkout", "-q", "main");
    commit("Add another thing");
    git("merge", "-q", "--no-ff", "--no-verify", "-m", "merge side", "side");

    expect(check("--range", `${base}..HEAD`)).toEqual({
      status: 1,
      output: [
        `Commit ${bad} "Fixing a thing":`,
        '  The subject starts with an imperative verb ("Add", not "Added" or "Adding").',
        "",
      ].join("\n"),
    });
  });

  it("passes a range whose subjects are all fine", () => {
    const base = git("rev-parse", "HEAD");
    commit("Add a thing");

    expect(check("--range", `${base}..HEAD`)).toEqual({
      status: 0,
      output: "",
    });
  });

  it("prints its usage without a message file or a range", () => {
    for (const args of [[], ["--range"]]) {
      expect(check(...args)).toEqual({
        status: 2,
        output:
          "Usage: commit-subject.ts <message-file> | --range <base>..<head>\n",
      });
    }
  });
});
