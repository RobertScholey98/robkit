import { basename, dirname } from "node:path";
import { defineConfig } from "eslint/config";
import coreSchema from "./core-schema.js";
import layer from "./layers.js";
import { policy } from "./policy.js";
import { testFiles } from "./test-files.js";

/**
 * Shared ESLint config with type-aware rules: the policy every install
 * gets too, and the rules that know robkit's own packages.
 * @param {string} tsconfigRootDir the calling package's directory, usually `import.meta.dirname`
 */
export function config(tsconfigRootDir) {
  const published = basename(dirname(tsconfigRootDir)) === "packages";
  // printToConsole and reportToConsole, the defaults of every Print and Report.
  const writesToConsole =
    basename(tsconfigRootDir) === "input" ? ["src/report.ts"] : [];
  return defineConfig(
    policy(tsconfigRootDir, { "core-schema": coreSchema, layer }),
    {
      rules: { "robkit/core-schema": "error", "robkit/layer": "error" },
    },
    // A published package's code prints through the Print runCommand hands
    // a command, or reports through a Report, so a test can see what it
    // says. @robkit/input's report.ts is the one place that writes to the
    // console.
    published
      ? {
          files: ["src/**"],
          ignores: [...testFiles, ...writesToConsole],
          rules: { "no-console": "error" },
        }
      : {},
  );
}
