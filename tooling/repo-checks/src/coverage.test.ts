import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  coverageScopeIn,
  loweredThresholds,
  readCoverage,
  readWorkspaceCoverage,
  thresholdsBelowCoverage,
  thresholdsIn,
  unexplainedScopeChanges,
} from "./coverage.ts";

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

describe("coverageScopeIn", () => {
  it("reads include and exclude without layout or comments", () => {
    expect(
      coverageScopeIn(`export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    coverage: {
      include: ["src/**"],
      // Helpers.
      // coverage-scope: main.ts only starts the server.
      exclude: [
        "src/test/**", // Test helpers.
        "src/main.ts",
      ],
    },
  },
});
`),
    ).toEqual({
      include: '["src/**"]',
      exclude: '["src/test/**","src/main.ts"]',
      reasons: ["main.ts only starts the server."],
    });
  });

  it("finds none in a config that measures everything", () => {
    expect(coverageScopeIn("export default defineConfig({});")).toEqual({
      include: undefined,
      exclude: undefined,
      reasons: [],
    });
  });
});

describe("unexplainedScopeChanges", () => {
  const path = "packages/guard/vitest.config.ts";
  const scope = (include: string, reasons: string[] = []) => ({
    include,
    exclude: undefined,
    reasons,
  });

  it("accepts a scope that stays", () => {
    expect(unexplainedScopeChanges(path, scope("a"), scope("a"))).toEqual([]);
  });

  it("accepts a new config, or one that's gone", () => {
    expect(unexplainedScopeChanges(path, undefined, scope("a"))).toEqual([]);
    expect(unexplainedScopeChanges(path, scope("a"), undefined)).toEqual([]);
  });

  it("reports a change with no new reason", () => {
    expect(
      unexplainedScopeChanges(path, scope("a", ["old"]), scope("b", ["old"])),
    ).toEqual([
      `${path} changes coverage.include, so its thresholds would measure other files. Undo it, or say why in a new comment in that file: // coverage-scope: <why>`,
    ]);
  });

  it("refuses an empty reason", () => {
    expect(
      unexplainedScopeChanges(path, scope("a"), scope("b", [""])),
    ).toHaveLength(1);
  });

  it("accepts a change with a new reason", () => {
    expect(
      unexplainedScopeChanges(path, scope("a"), scope("b", ["why"])),
    ).toEqual([]);
  });
});

describe("the robkit workspace", () => {
  it("measures coverage, with thresholds, in every package with tests but e2e", async () => {
    const packages = await readWorkspaceCoverage(
      join(import.meta.dirname, "../../.."),
    );

    expect(packages.map((p) => p.name)).toEqual(
      expect.arrayContaining(["@robkit/guard", "@internal/site"]),
    );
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

// The command lines, run as CI runs them.
const script = join(import.meta.dirname, "coverage.ts");

describe("coverage.ts lowered", () => {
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
      [script, "lowered", ...args],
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

  it("compares against where the branch left its base, not the base's tip", async () => {
    git("switch", "-q", "-c", "change");
    await write("packages/guard/src/index.ts", "export {};\n");
    git("add", "-A");
    git("commit", "-q", "-m", "Change the guard");
    git("switch", "-q", "main");
    await write(guard, config(95));
    git("commit", "-q", "-am", "Raise the guard's threshold");
    git("switch", "-q", "change");

    expect(check("main")).toEqual({ status: 0, output: "" });
  });

  describe("what coverage measures", () => {
    /** A config measuring `scope`, with `comment` above it. */
    const scoped = (scope: string, comment = "") =>
      `export default { test: { coverage: {\n${comment}${scope}\nthresholds: { lines: 90 } } } };\n`;
    const start = 'include: ["src/**"], exclude: ["src/test/**"],';

    beforeEach(async () => {
      await write(guard, scoped(start));
      git("commit", "-q", "-am", "Measure src");
    });

    it.each([
      [
        "narrowing include",
        'include: ["src/index.ts"], exclude: ["src/test/**"],',
        "include",
      ],
      [
        "widening exclude",
        'include: ["src/**"], exclude: ["src/test/**", "src/hard.ts"],',
        "exclude",
      ],
      ["removing include", 'exclude: ["src/test/**"],', "include"],
      ["removing exclude", 'include: ["src/**"],', "exclude"],
    ])("fails %s without a reason", async (_, scope, field) => {
      await write(guard, scoped(scope));

      expect(check("main")).toEqual({
        status: 1,
        output: `${guard} changes coverage.${field}, so its thresholds would measure other files. Undo it, or say why in a new comment in that file: // coverage-scope: <why>\n`,
      });
    });

    it("passes a change with a reason", async () => {
      await write(
        guard,
        scoped(
          'include: ["src/**"], exclude: ["src/test/**", "src/main.ts"],',
          "// coverage-scope: main.ts only starts the server; tests spawn it.\n",
        ),
      );

      expect(check("main")).toEqual({ status: 0, output: "" });
    });

    it("doesn't count a reason the base already had", async () => {
      const reason = "// coverage-scope: main.ts only starts the server.\n";
      await write(
        guard,
        scoped('include: ["src/**"], exclude: ["src/main.ts"],', reason),
      );
      git("commit", "-q", "-am", "Leave main.ts out");
      git("switch", "-q", "-c", "change");
      await write(
        guard,
        scoped('include: ["src/**"], exclude: ["src/*.ts"],', reason),
      );

      expect(check("main").status).toBe(1);
    });

    it("passes the same scope written another way", async () => {
      await write(
        guard,
        scoped(
          'include: [\n  "src/**",\n],\n// Helpers.\nexclude: ["src/test/**"],',
        ),
      );

      expect(check("main")).toEqual({ status: 0, output: "" });
    });
  });

  it("prints its usage without a base", () => {
    expect(check()).toEqual({
      status: 2,
      output: "Usage: coverage.ts lowered <base-ref> | ratchet\n",
    });
  });
});

describe("coverage.ts ratchet", () => {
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
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [script, "ratchet"],
      {
        cwd: repo,
        encoding: "utf8",
      },
    );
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
