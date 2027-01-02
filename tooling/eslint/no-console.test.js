import { join } from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { config } from "./index.js";

const root = join(import.meta.dirname, "..", "..");

/**
 * Whether console use fails lint in `file` of the workspace package at
 * `dir`, with the shared config that package's eslint.config.js uses. It
 * reads the config for the file and lints nothing, since linting a
 * TypeScript file loads its whole package's types.
 * @param {string} dir
 * @param {string} file
 */
async function failsConsole(dir, file) {
  const packageDir = join(root, dir);
  const eslint = new ESLint({
    cwd: packageDir,
    overrideConfigFile: true,
    overrideConfig: config(packageDir),
  });
  /** @type {{ rules?: Record<string, unknown[]> }} */
  const found = await eslint.calculateConfigForFile(join(packageDir, file));
  const severity = found.rules?.["no-console"]?.[0];
  return severity === 2 || severity === "error";
}

describe("console in a published package", () => {
  it("fails in its src, where a command prints through runCommand's print", async () => {
    expect(await failsConsole("packages/dev", "src/example.js")).toBe(true);
    expect(await failsConsole("packages/dev", "src/runner.ts")).toBe(true);
  });

  it("passes in @robkit/input's report.ts, which holds the defaults", async () => {
    expect(await failsConsole("packages/input", "src/report.ts")).toBe(false);
  });

  it("passes in create-robkit's entry file, which imports nothing before it checks Node", async () => {
    expect(
      await failsConsole(
        "packages/create-robkit",
        "src/create-robkit-command.ts",
      ),
    ).toBe(false);
    expect(
      await failsConsole("packages/create-robkit", "src/init-command.ts"),
    ).toBe(true);
  });

  it("passes in robkit upgrade's first step, which is frozen", async () => {
    expect(
      await failsConsole("packages/create-robkit", "src/upgrade-handover.ts"),
    ).toBe(false);
  });

  it("passes in a test helper", async () => {
    expect(await failsConsole("packages/dev", "src/test/example.js")).toBe(
      false,
    );
  });

  it("passes outside src, such as a script", async () => {
    expect(
      await failsConsole("packages/create-robkit", "scripts/example.js"),
    ).toBe(false);
  });

  it("passes in a tooling package, whose checks print what they find", async () => {
    expect(await failsConsole("tooling/repo-checks", "src/example.js")).toBe(
      false,
    );
  });
});
