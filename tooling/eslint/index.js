import { basename, dirname } from "node:path";
import { defineConfig } from "eslint/config";
import coreSchema from "./core-schema.js";
import layer from "./layers.js";
import { policy } from "./policy.js";
import { testFiles } from "./test-files.js";

/**
 * The files in a published package's src that write to the console, by
 * the package's folder.
 * @type {Record<string, string[]>}
 */
const consoleWriters = {
  // printToConsole and reportToConsole, the defaults of every Print and Report.
  input: ["src/report.ts"],
  "create-robkit": [
    // It says Node is too old before it imports anything, so it can't
    // import those two.
    "src/create-robkit-command.ts",
    // Frozen as 0.1.0 ships it, and upgrade-handover.test.ts fails a change.
    "src/upgrade-handover.ts",
  ],
};

/**
 * Shared ESLint config with type-aware rules: the policy every install
 * gets too, and the rules that know robkit's own packages.
 * @param {string} tsconfigRootDir the calling package's directory, usually `import.meta.dirname`
 */
export function config(tsconfigRootDir) {
  const published = basename(dirname(tsconfigRootDir)) === "packages";
  const writesToConsole = consoleWriters[basename(tsconfigRootDir)] ?? [];
  return defineConfig(
    policy(tsconfigRootDir, { "core-schema": coreSchema, layer }),
    {
      rules: { "robkit/core-schema": "error", "robkit/layer": "error" },
    },
    // A published package's code prints through the Print runCommand hands
    // a command, or reports through a Report, so a test can see what it
    // says. consoleWriters names the files that write to the console.
    published
      ? {
          files: ["src/**"],
          ignores: [...testFiles, ...writesToConsole],
          rules: { "no-console": "error" },
        }
      : {},
  );
}
