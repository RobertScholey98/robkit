import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CommandProblem } from "@robkit/input/command";
import { describe, expect, it } from "vitest";
import { checkPrerequisites } from "./prerequisites.ts";
import { runDev } from "./runner.ts";
import {
  envWithPath,
  fakeCommands,
  type FakeAnswers,
} from "./test/fake-commands.ts";

const pnpm11: FakeAnswers = { "--version": { output: "11.28.9", code: 0 } };
const pnpm9: FakeAnswers = { "--version": { output: "9.15.0", code: 0 } };

/** What a generated install's package.json says it needs. */
const generated = {
  engines: { node: ">=24" },
  packageManager: "pnpm@11.28.9",
};

/** An install's folder whose package.json is `manifest`, or with none. */
async function installWith(manifest?: unknown): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "robkit-"));
  if (manifest !== undefined) {
    await writeFile(join(root, "package.json"), JSON.stringify(manifest));
  }
  return root;
}

async function check(
  commands: Record<string, FakeAnswers>,
  {
    nodeVersion = "24.11.0",
    manifest = generated,
  }: { nodeVersion?: string; manifest?: unknown } = {},
): Promise<string[]> {
  const { dir, calls } = await fakeCommands(commands);
  const root = await installWith(manifest);
  await checkPrerequisites(root, envWithPath(dir), nodeVersion);
  return calls();
}

describe("checkPrerequisites", { concurrent: true }, () => {
  it("passes when Node and pnpm are what the install names", async () => {
    expect(await check({ pnpm: pnpm11 })).toEqual(["pnpm --version"]);
  });

  it("says to install the Node the install names on an older Node", async () => {
    const checking = check({ pnpm: pnpm11 }, { nodeVersion: "22.12.0" });

    await expect(checking).rejects.toThrow(CommandProblem);
    await expect(checking).rejects.toThrow(
      "This install needs Node 24 or later, as its package.json says, and this is Node 22.12.0. Install Node 24, such as with nvm install 24, then run pnpm dev again.",
    );
  });

  it("reads the oldest Node from engines.node, not a number of its own", async () => {
    const manifest = { engines: { node: ">=26" } };

    await expect(check({}, { manifest })).rejects.toThrow(
      "This install needs Node 26 or later",
    );
  });

  it("says how to get pnpm when it doesn't run", async () => {
    await expect(check({})).rejects.toThrow(
      "pnpm --version didn't run. Install pnpm 11 or later, with corepack enable or npm install -g pnpm, then run pnpm dev again.",
    );
  });

  it("says how to get a newer pnpm on one older than packageManager names", async () => {
    await expect(check({ pnpm: pnpm9 })).rejects.toThrow(
      "This install needs pnpm 11 or later, as its package.json says, and pnpm --version says 9.15.0. Run corepack enable or npm install -g pnpm, then run pnpm dev again.",
    );
  });

  it("names Node and pnpm together when neither will do", async () => {
    const checking = check({ pnpm: pnpm9 }, { nodeVersion: "22.12.0" });

    const failed: unknown = await checking.catch((error: unknown) => error);

    expect(failed).toBeInstanceOf(AggregateError);
    const said =
      failed instanceof AggregateError
        ? failed.errors.map((each) => String(each))
        : [];
    expect(said).toEqual([
      expect.stringContaining("This install needs Node 24 or later"),
      expect.stringContaining("This install needs pnpm 11 or later"),
    ]);
  });

  it("checks nothing the install's package.json doesn't name", async () => {
    expect(await check({}, { nodeVersion: "1.0.0", manifest: {} })).toEqual([]);
  });

  it("checks nothing in a folder with no package.json", async () => {
    const { dir } = await fakeCommands({});
    const root = await installWith();

    await expect(
      checkPrerequisites(root, envWithPath(dir), "1.0.0"),
    ).resolves.toBeUndefined();
  });

  it("says which file to fix when package.json isn't JSON", async () => {
    const root = await mkdtemp(join(tmpdir(), "robkit-"));
    await writeFile(join(root, "package.json"), "{");

    const checking = checkPrerequisites(root, {});

    await expect(checking).rejects.toThrow(CommandProblem);
    await expect(checking).rejects.toThrow(
      `${join(root, "package.json")} isn't valid JSON`,
    );
  });
});

describe("runDev", () => {
  it("checks Node and pnpm before it asks Docker anything", async () => {
    const { dir, calls } = await fakeCommands({ pnpm: pnpm9, docker: {} });
    const root = await installWith(generated);
    await writeFile(join(root, "robkit.json"), "{}\n");

    await expect(runDev(root, envWithPath(dir))).rejects.toThrow(
      "This install needs pnpm 11 or later",
    );
    expect(await calls()).toEqual(["pnpm --version"]);
  });
});
