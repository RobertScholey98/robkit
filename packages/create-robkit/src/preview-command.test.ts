import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { drive } from "./test/drive.ts";

const bin = fileURLToPath(new URL("preview-command.ts", import.meta.url));

// What the command does is tested in this process, in preview.test.ts.
// This checks that the entry file runs it and exits as a command does.
describe("pnpm preview-install", () => {
  it("prints a problem alone and exits 1", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "robkit-"));

    const { code, output } = await drive(bin, cwd, ["a", "b"]);

    expect(code).toBe(1);
    expect(output).toContain(
      "Usage: pnpm preview-install [folder] [--stack <name>]",
    );
    expect(output).not.toContain("    at ");
  });
});
