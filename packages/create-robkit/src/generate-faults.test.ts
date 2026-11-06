// What generating an install does with a template robkit ships that's
// broken: a fault in robkit, which names what it was doing.
import { describe, expect, it, vi } from "vitest";
import { defaultChoices } from "./choices.ts";
import { appFiles, generateInstall } from "./generate.ts";
import type { RobkitRepo } from "./robkit-repo.ts";

vi.mock(import("./robkit-repo.ts"), async (original) => {
  const real = await original();
  return {
    ...real,
    // robkit's catalog without hono, which the example stacks take from it.
    readRobkitRepo: async (): Promise<RobkitRepo> => {
      const repo = await real.readRobkitRepo();
      const catalog = new Map(repo.catalog);
      catalog.delete("hono");
      return { ...repo, catalog };
    },
  };
});

describe("a broken template robkit ships", () => {
  it("names the app whose template has no package.json", () => {
    expect(() => appFiles(new Map([["index.ts", ""]]), "notes")).toThrow(
      new Error("Couldn't write apps/notes: its template has no package.json."),
    );
  });

  it("names a dependency a template takes from the catalog when robkit's catalog lacks it", async () => {
    await expect(generateInstall(defaultChoices)).rejects.toThrow(
      new Error(
        "Couldn't write the install's catalog: robkit's own catalog has no version of hono, which a template's package.json takes from it.",
      ),
    );
  });
});
