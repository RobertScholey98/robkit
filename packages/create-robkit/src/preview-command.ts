#!/usr/bin/env node
// pnpm preview-install: keeps one linked install up to date with this
// checkout's templates, for working on them. See the README's "Change a
// template". What it does is previewInstall in preview.ts, so its tests
// run in the test's own process.
import { runCommand } from "@robkit/dev/cli";
import { previewInstall } from "./preview.ts";

process.exitCode = await runCommand(async () => {
  console.log(await previewInstall(process.argv.slice(2), process.cwd()));
  return 0;
});
