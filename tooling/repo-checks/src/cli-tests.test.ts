// Every command line here, a module that sets its exit code, has a test
// beside it that runs it as a child process. A broken entry point then fails
// here rather than first on CI. A module that holds a check and its command
// line keeps the command line at its end, under `if (import.meta.main)`, so
// importing the module for its check runs nothing, and between `v8 ignore
// start` and `stop` comments, since coverage can't see a child process. A
// script named check-*, print-*, new-* or release-* is a command line
// alone, which vitest.config.ts leaves out of coverage.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const here = import.meta.dirname;

async function text(file: string): Promise<string> {
  return readFile(join(here, file), "utf8");
}

describe("the repo checks' command lines", () => {
  it("each have a test that runs them as a child process", async () => {
    const files = await readdir(here);
    const commandLines: string[] = [];
    // Neither a script vitest.config.ts leaves out of coverage by its name,
    // nor a module whose command line coverage is told to ignore.
    const measured: string[] = [];
    for (const file of files) {
      if (!file.endsWith(".ts") || file.endsWith(".test.ts")) continue;
      const source = await text(file);
      if (!source.includes("process.exit(")) continue;
      commandLines.push(file);
      const ignored =
        source.includes("if (import.meta.main) {") &&
        source.includes("/* v8 ignore start */") &&
        source.includes("/* v8 ignore stop */");
      if (!ignored && !/^(check|print|new|release)-/.test(file)) {
        measured.push(file);
      }
    }
    const untested: string[] = [];
    for (const file of commandLines) {
      const test = file.replace(/\.ts$/, ".test.ts");
      const body = files.includes(test) ? await text(test) : "";
      const runsIt = body.includes(`"${file}"`) && body.includes("spawnSync(");
      if (!runsIt) untested.push(file);
    }

    expect(commandLines).toContain("check-pr-ticket.ts");
    expect(commandLines).toContain("coverage.ts");
    expect(commandLines).toContain("commit-subject.ts");
    expect(untested).toEqual([]);
    expect(measured).toEqual([]);
  });
});
