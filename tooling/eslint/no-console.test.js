import { join } from "node:path";
import { Linter } from "eslint";
import { describe, expect, it } from "vitest";
import { config } from "./index.js";

const root = join(import.meta.dirname, "..", "..");

/**
 * Lints `code` as `file` in the workspace package at `dir`, with the
 * shared config that package's eslint.config.js uses, and returns the rule
 * of each problem that fails lint.
 * @param {string} dir
 * @param {string} file
 * @param {string} code
 */
function lint(dir, file, code) {
  const packageDir = join(root, dir);
  return new Linter({ cwd: packageDir })
    .verify(code, config(packageDir), join(packageDir, file))
    .filter((m) => m.severity === 2)
    .map((m) => m.ruleId);
}

const printing = 'console.log("Added apps/notes.");\n';

describe("console in a published package", () => {
  it("fails in its src, where a command prints through runCommand's print", () => {
    expect(lint("packages/dev", "src/example.js", printing)).toEqual([
      "no-console",
    ]);
    // A TypeScript file must be one of the package's own to parse.
    expect(lint("packages/dev", "src/runner.ts", printing)).toEqual([
      "no-console",
    ]);
  });

  it("passes in @robkit/input's report.ts, which holds the defaults", () => {
    expect(lint("packages/input", "src/report.ts", printing)).toEqual([]);
  });

  it("passes in create-robkit's entry file, which imports nothing before it checks Node", () => {
    expect(
      lint("packages/create-robkit", "src/create-robkit-command.ts", printing),
    ).toEqual([]);
    expect(
      lint("packages/create-robkit", "src/init-command.ts", printing),
    ).toEqual(["no-console"]);
  });

  it("passes in robkit upgrade's first step, which is frozen", () => {
    expect(
      lint("packages/create-robkit", "src/upgrade-handover.ts", printing),
    ).toEqual([]);
  });

  it("passes in a test helper", () => {
    expect(lint("packages/dev", "src/test/example.js", printing)).toEqual([]);
  });

  it("passes outside src, such as a script", () => {
    expect(
      lint("packages/create-robkit", "scripts/example.js", printing),
    ).toEqual([]);
  });

  it("passes in a tooling package, whose checks print what they find", () => {
    expect(lint("tooling/repo-checks", "src/example.js", printing)).toEqual([]);
  });
});
