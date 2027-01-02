import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { readyStacks, type Stack } from "./choices.ts";
import { stackTemplate } from "./generate.ts";

/** Each stack's server file, and the one call that gets it its guard. */
const serverFile = {
  start: { path: "src/server.ts", call: "guarded(entry)" },
  "react-hono": { path: "src/server.tsx", call: "app.use(guarded())" },
  "react-spa": { path: "src/server.ts", call: "app.use(guarded())" },
  express: { path: "src/server.tsx", call: "app.use(guarded())" },
  next: { path: "src/proxy.ts", call: "export const proxy = guarded()" },
  go: {
    path: "server.go",
    call: "guarded, err := session.Guarded(session.Options{})",
  },
} satisfies Record<Stack, { path: string; call: string }>;

/** What an app would use to read the guard's settings by hand. */
const readsSettings =
  /@robkit\/input|ROBKIT_APP|ROBKIT_CORE_URL|readGuardEnv|ReadGuardEnv|readCoreUrl|orExit/;

describe("the server files", () => {
  it.each(readyStacks)(
    "gets a %s app its guard in one call, reading no setting itself",
    async (stack) => {
      const { path, call } = serverFile[stack];
      const file = (await stackTemplate(stack)).get(path) ?? "";

      expect(file).toContain(call);
      expect(file).not.toMatch(readsSettings);
    },
  );

  it("gives Start's server file its imports, the viewer's type and one call", async () => {
    const file = (await stackTemplate("start")).get("src/server.ts") ?? "";

    expect(file.split("\n").filter((line) => /^[^/\s]/.test(line))).toEqual([
      'import { guarded, type GuardedContext } from "@robkit/start";',
      'import entry from "@tanstack/react-start/server-entry";',
      'declare module "@tanstack/react-start" {',
      "}",
      "export default guarded(entry);",
    ]);
  });

  it("gives admin's guard only its access rule, and core's origin from coreOrigin()", async () => {
    const server = await readFile(
      new URL("../templates/base/apps/admin/src/server.ts", import.meta.url),
      "utf8",
    );

    expect(server).toContain(
      'import { coreOrigin, guarded } from "@robkit/hono";',
    );
    expect(server).toContain('import { isRecord } from "@robkit/input";');
    expect(server).toContain(
      'app.use(guarded({ access: { kind: "owner" } }));',
    );
    expect(server).toContain("const core = coreOrigin();");
    expect(server).not.toMatch(
      /ROBKIT_APP|ROBKIT_CORE_URL|readCoreUrl|orExit|app: "admin"/,
    );
  });
});
