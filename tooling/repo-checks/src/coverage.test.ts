import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, afterEach, beforeEach } from "vitest";
import { loweredThresholds, readCoverage, readWorkspaceCoverage, thresholdsBelowCoverage, thresholdsIn } from "./coverage.ts";

const config = (
  thresholds: string,
) => `import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      include: ["src/**"],
      thresholds: ${thresholds},
    },
  },
});
`;

describe("thresholdsIn", () => {
  it("reads a config's thresholds", () => {
    expect(
      thresholdsIn(
        config("{ statements: 95, branches: 90.5, functions: 80, lines: 96 }"),
      ),
    ).toEqual({ statements: 95, branches: 90.5, functions: 80, lines: 96 });
  });

  it("reads thresholds Prettier wrapped onto several lines", () => {
    expect(
      thresholdsIn(config("{\n  statements: 95,\n  lines: 96,\n}")),
    ).toEqual({ statements: 95, lines: 96 });
  });

  it("finds none in a config without them", () => {
    expect(thresholdsIn("export default defineConfig({});")).toBeUndefined();
  });
});

describe("loweredThresholds", () => {
  const path = "packages/guard/vitest.config.ts";

  it("accepts thresholds that stay or go up", () => {
    expect(
      loweredThresholds(
        path,
        { statements: 90, lines: 90 },
        { statements: 90, lines: 95 },
      ),
    ).toEqual([]);
  });

  it("accepts thresholds where there were none", () => {
    expect(loweredThresholds(path, undefined, { lines: 90 })).toEqual([]);
  });

  it("reports a lowered threshold", () => {
    expect(loweredThresholds(path, { lines: 90 }, { lines: 89 })).toEqual([
      `${path} lowers the lines threshold from 90 to 89.`,
    ]);
  });

  it("reports a dropped threshold", () => {
    expect(
      loweredThresholds(path, { lines: 90, branches: 80 }, { lines: 90 }),
    ).toEqual([`${path} drops the branches threshold, which was 80.`]);
  });

  it("reports thresholds that are gone", () => {
    expect(loweredThresholds(path, { lines: 90 }, undefined)).toEqual([
      `${path} no longer sets coverage thresholds.`,
    ]);
  });
});

describe("the robkit workspace", () => {
  it("measures coverage, with thresholds, in every package with tests but e2e", async () => {
    const packages = await readWorkspaceCoverage(
      join(import.meta.dirname, "../../.."),
    );

    expect(packages.map((p) => p.name)).toContain("@robkit/guard");
    expect(
      packages
        .filter((p) => p.name !== "@internal/e2e")
        .filter((p) => !p.coverage || p.thresholds === undefined)
        .map((p) => p.name),
    ).toEqual([]);
  });
});

/** One file's Istanbul coverage: statements by the line each starts on. */
const file = (
  statements: [line: number, count: number][],
  functions: number[],
  branches: number[][],
) => ({
  statementMap: Object.fromEntries(
    statements.map(([line], i) => [String(i), { start: { line } }]),
  ),
  s: Object.fromEntries(statements.map(([, count], i) => [String(i), count])),
  f: Object.fromEntries(functions.map((count, i) => [String(i), count])),
  b: Object.fromEntries(branches.map((counts, i) => [String(i), counts])),
});

describe("readCoverage", () => {
  it("totals every file the way Vitest checks thresholds", () => {
    const json = {
      "/a.ts": file(
        [
          [1, 1],
          [2, 0],
          [2, 3],
        ],
        [1, 0],
        [[1, 0, 2]],
      ),
      "/b.ts": file([[1, 0]], [0], [[0, 0]]),
    };
    // 2 of 4 statements, 1 of 3 functions, 2 of 5 branches, and 2 of 3
    // lines: a line counts when any statement on it ran.
    expect(readCoverage(json, "coverage-final.json")).toEqual({
      statements: 50,
      functions: 33.33,
      branches: 40,
      lines: 66.66,
    });
  });

  it("counts a package with nothing to cover as fully covered", () => {
    expect(readCoverage({}, "coverage-final.json")).toEqual({
      statements: 100,
      functions: 100,
      branches: 100,
      lines: 100,
    });
  });

  it.each([
    ["a list", [], "coverage-final.json must be a JSON object."],
    [
      "a file without counts",
      { "/a.ts": { s: {} } },
      "coverage-final.json has no Istanbul coverage for /a.ts.",
    ],
    [
      "a statement without a line",
      { "/a.ts": { ...file([], [], []), statementMap: { 0: {} } } },
      "coverage-final.json has no Istanbul coverage for /a.ts.",
    ],
  ])("refuses %s", (_, json, error) => {
    expect(readCoverage(json, "coverage-final.json")).toEqual({ error });
  });
});

describe("thresholdsBelowCoverage", () => {
  const measured = { statements: 90, branches: 82.5, functions: 80, lines: 92 };

  it("passes thresholds within 2 points of what the tests cover", () => {
    expect(
      thresholdsBelowCoverage(
        "packages/guard/vitest.config.ts",
        { statements: 88, branches: 82, functions: 80, lines: 92 },
        measured,
      ),
    ).toEqual([]);
  });

  it("names each threshold more than 2 points under, and what to raise it to", () => {
    expect(
      thresholdsBelowCoverage(
        "packages/guard/vitest.config.ts",
        { statements: 87, branches: 80 },
        measured,
      ),
    ).toEqual([
      "packages/guard/vitest.config.ts sets the statements threshold to 87, but its tests cover 90%. Raise it to 90.",
      "packages/guard/vitest.config.ts sets the branches threshold to 80, but its tests cover 82.5%. Raise it to 82.",
    ]);
  });
});

describe("coverage.ts lowered", () => {
const script = join(import.meta.dirname, "check-coverage-thresholds.ts");
const guard = "packages/guard/vitest.config.ts";

let repo: string;

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

async function write(path: string, text: string) {
  await mkdir(join(repo, path, ".."), { recursive: true });
  await writeFile(join(repo, path), text);
}

const config = (lines: number) =>
  `export default { test: { coverage: { thresholds: { lines: ${String(lines)} } } } };\n`;

function check(...args: string[]) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [script, ...args],
    { cwd: repo, encoding: "utf8" },
  );
  return { status, output: stdout + stderr };
}

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "coverage-thresholds-"));
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.com");
  await write("packages/guard/package.json", "{}\n");
  await write(guard, config(90));
  git("add", "-A");
  git("commit", "-q", "-m", "Start");
});

afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("check-coverage-thresholds", () => {
  it("passes when every threshold stays or rises", async () => {
    await write(guard, config(95));

    expect(check("main")).toEqual({ status: 0, output: "" });
  });

  it("fails when a threshold goes down", async () => {
    await write(guard, config(85));

    expect(check("main")).toEqual({
      status: 1,
      output: `${guard} lowers the lines threshold from 90 to 85.\n`,
    });
  });

  it("fails when a package's config goes but the package stays", async () => {
    await rm(join(repo, guard));

    expect(check("main")).toEqual({
      status: 1,
      output: `${guard} no longer sets coverage thresholds.\n`,
    });
  });

  it("lets a package go with its config", async () => {
    await rm(join(repo, "packages/guard"), { recursive: true });

    expect(check("main")).toEqual({ status: 0, output: "" });
  });

  it("prints its usage without a base", () => {
    expect(check()).toEqual({
      status: 2,
      output: "Usage: check-coverage-thresholds.ts <base-ref>\n",
    });
  });
});
});

describe("coverage.ts ratchet", () => {
const script = join(import.meta.dirname, "check-coverage-ratchet.ts");
const guard = "packages/guard/vitest.config.ts";
const report = "packages/guard/coverage/coverage-final.json";

let repo: string;

async function write(path: string, text: string) {
  await mkdir(join(repo, path, ".."), { recursive: true });
  await writeFile(join(repo, path), text);
}

const config = (lines: number) =>
  `export default { test: { coverage: { thresholds: { lines: ${String(lines)} } } } };\n`;

/** A report in which `covered` of 10 one-statement lines ran. */
const coverage = (covered: number) =>
  JSON.stringify({
    "/src/guard.ts": {
      statementMap: Object.fromEntries(
        Array.from({ length: 10 }, (_, i) => [i, { start: { line: i + 1 } }]),
      ),
      s: Object.fromEntries(
        Array.from({ length: 10 }, (_, i) => [i, i < covered ? 1 : 0]),
      ),
      f: {},
      b: {},
    },
  });

function check() {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script], {
    cwd: repo,
    encoding: "utf8",
  });
  return { status, output: stdout + stderr };
}

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "coverage-ratchet-"));
  execFileSync("git", ["init", "-q"], { cwd: repo });
  await write(guard, config(90));
});

afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("check-coverage-ratchet", () => {
  it("passes a threshold within 2 points of what the tests cover", async () => {
    await write(report, coverage(9));

    expect(check()).toEqual({ status: 0, output: "" });
  });

  it("fails a threshold more than 2 points under, naming the number to raise it to", async () => {
    await write(report, coverage(10));

    expect(check()).toEqual({
      status: 1,
      output: `${guard} sets the lines threshold to 90, but its tests cover 100%. Raise it to 100.\n`,
    });
  });

  it("fails when a package with thresholds has no coverage report", () => {
    expect(check()).toEqual({
      status: 1,
      output: `${report} is missing. Run the package's tests first.\n`,
    });
  });

  it("skips a package without thresholds", async () => {
    await write(guard, "export default {};\n");

    expect(check()).toEqual({ status: 0, output: "" });
  });
});
});
