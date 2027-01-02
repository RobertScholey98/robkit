import { execFile } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { slug } from "@internal/test-session";
import { isRecord } from "@robkit/input";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import { useDevStack } from "./dev-stack.ts";
import { createInstall } from "./install.ts";

const run = promisify(execFile);
let dir: string;

beforeAll(async () => {
  dir = await createInstall({ exampleStack: "react-hono" }, { add: false });
});

afterAll(async () => {
  if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 3 });
});

const dev = useDevStack({ name: "clock", dir: () => dir }, async (cwd) => {
  const app = join(cwd, "apps/clock");
  await mkdir(app);
  const guide = await readFile(
    new URL("../../../docs/app-integration.md", import.meta.url),
    "utf8",
  );
  // Run the two listings readers copy, so the guide and fixture stay in step.
  for (const [file, language] of [
    ["package.json", "json"],
    ["server.js", "js"],
  ] as const) {
    const marker = "```" + language + "\n";
    const source = guide.split(marker)[1]?.split("\n```")[0];
    if (!source) throw new Error(`Missing ${file} in the clock guide.`);
    await writeFile(join(app, file), source + "\n");
  }
  await run("pnpm", ["install", "--no-frozen-lockfile"], { cwd });
});

it("registers the guide's clock in core and serves the signed-out viewer through the proxy", async () => {
  const clock = dev.hostOf(slug("clock"));
  const reply = await dev.eventually(() => dev.send(clock, "/"));
  const body: unknown = JSON.parse(reply.body);
  if (!isRecord(body) || typeof body.time !== "string") {
    throw new Error(`Unexpected clock response: ${reply.body}`);
  }
  expect(body).toEqual({
    time: new Date(body.time).toISOString(),
    viewer: "nobody",
  });
  const access = await dev.send(dev.hostOf("core"), "/apps/clock/access");
  expect(access.status).toBe(200);
  expect(JSON.parse(access.body)).toEqual({ kind: "open" });
});

it("gives the migrating example a schema and requests its database URL, skipping clock", async () => {
  await dev.eventually(() => dev.send(dev.hostOf("core"), "/status"));
  const sql = postgres(dev.journey().adminUrl, { max: 1 });
  try {
    const schemas = await sql`
      select schema_name from information_schema.schemata
      where schema_name in ('clock', 'example')`;
    expect([...schemas]).toEqual([{ schema_name: "example" }]);
  } finally {
    await sql.end();
  }
  const { stdout } = await run(
    "pnpm",
    ["run", "--silent", "robkit", "database-urls"],
    {
      cwd: dir,
      env: {
        ...process.env,
        ROBKIT_ADMIN_DATABASE_URL: dev.journey().adminUrl,
        ROBKIT_DB_SECRET: "only for the clock test, at least 32 characters",
      },
    },
  );
  expect(
    stdout
      .trim()
      .split("\n")
      .map((line) => line.split("=")[0]),
  ).toEqual(["CORE_DATABASE_URL", "EXAMPLE_DATABASE_URL"]);
});
