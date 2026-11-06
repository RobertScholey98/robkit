import { describe, expect, it } from "vitest";
import { CommandProblem } from "./run-command.ts";
import { runDev } from "./runner.ts";

describe("runDev", () => {
  it("refuses a config problem as a CommandProblem before it starts anything", async () => {
    const printed: string[] = [];

    const running = runDev(
      "no-install-here",
      { ROBKIT_DEV_PORT: "0" },
      (line) => printed.push(line),
    );

    await expect(running).rejects.toEqual(
      new CommandProblem(
        'ROBKIT_DEV_PORT is "0", which isn\'t a port. Set it to a whole number from 1 to 65535, or leave it unset for 3000.',
      ),
    );
    await expect(running).rejects.toBeInstanceOf(CommandProblem);
    expect(printed).toEqual([]);
  });
});
