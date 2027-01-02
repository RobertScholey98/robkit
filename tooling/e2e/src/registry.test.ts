// An install the way a new owner makes one: `npm create robkit` from a
// registry, in a folder with no robkit checkout in reach. Nothing is on npm
// yet, so a local registry serves robkit's packed packages, published
// seconds ago, and sends every other request on to npm.
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeWhenGone } from "@internal/test-postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { useDevStack } from "./dev-stack.ts";
import { addedSlug, exampleSlug } from "./install.ts";
import { ownerJourney } from "./owner-journey.ts";
import {
  packRobkit,
  registryEnv,
  run,
  serveRobkit,
  type LocalRegistry,
} from "./registry.ts";

/**
 * The apps robkit add gives the install. The example is on Start.
 *
 * Not covered: React SPA + Hono.
 */
const added = [
  // useDevStack waits for an app with this slug.
  { slug: addedSlug, stack: "react-hono" },
  { slug: "express", stack: "express" },
  { slug: "nextjs", stack: "next" },
  { slug: "gopher", stack: "go" },
];

const robkitModule = "github.com/RobertScholey98/robkit/go";

describe("an install from a registry", () => {
  let registry: LocalRegistry;
  /** A folder outside the repo, with no checkout above it. */
  let home: string;
  /** The install, with its example on Start and the apps in `added`. */
  let dir: string;
  /** Whether the install had vendor/robkit/go before its first Go app. */
  let hadGoModule: boolean;
  /**
   * What npm create left, read before any other command ran: whether the
   * robkit command was installed, and git's log.
   */
  let afterCreate: { installed: boolean; log: string };
  let env: NodeJS.ProcessEnv;

  beforeAll(async () => {
    home = await mkdtemp(join(tmpdir(), "robkit-registry-"));
    removeWhenGone({ path: home });
    const packed = join(home, "packed");
    await packRobkit(packed);
    registry = await serveRobkit(packed);
    env = registryEnv(registry, home);
    // npm passes create-robkit its registry as npm's setting only, so this
    // proves init hands it on to its own pnpm install.
    const npmCreateEnv = { ...env };
    delete npmCreateEnv.pnpm_config_registry;

    const version = registry.versions.get("create-robkit");
    await run(
      "npm",
      [
        "create",
        `robkit@${String(version)}`,
        "install",
        "--",
        "--stack",
        "start",
      ],
      { cwd: home, env: npmCreateEnv },
    );
    dir = join(home, "install");
    hadGoModule = existsSync(join(dir, "vendor/robkit/go"));
    afterCreate = {
      installed: existsSync(join(dir, "node_modules/.bin/robkit")),
      log: (await run("git", ["log", "--format=%s"], { cwd: dir, env })).trim(),
    };
    for (const { slug, stack } of added) {
      await run(
        "pnpm",
        ["run", "robkit", "add", slug, "--stack", stack, "--access", "open"],
        { cwd: dir, env },
      );
    }
    await run("pnpm", ["install"], { cwd: dir, env });
  }, 900_000);

  afterAll(async () => {
    await registry.close();
    // pnpm dev's last processes may still be writing as they stop.
    await rm(home, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 500,
    });
  });

  it("is installed and committed by npm create alone", () => {
    expect(afterCreate).toEqual({
      installed: true,
      log: "Make a robkit install",
    });
  });

  it("names robkit's packages at the versions packed, with no overrides for them", async () => {
    const settings = parse(
      await readFile(join(dir, "pnpm-workspace.yaml"), "utf8"),
      { schema: "failsafe" },
    ) as {
      catalog: Record<string, string>;
      overrides?: Record<string, string>;
    };
    const isRobkit = (name: string) =>
      name.startsWith("@robkit/") || name === "create-robkit";
    const catalogued = Object.entries(settings.catalog).filter(([name]) =>
      isRobkit(name),
    );

    expect(catalogued.length).toBeGreaterThan(0);
    for (const [name, version] of catalogued) {
      expect([name, version]).toEqual([name, registry.versions.get(name)]);
    }
    expect(Object.keys(settings.overrides ?? {}).filter(isRobkit)).toEqual([]);
  });

  it("installs robkit's packages under pnpm's release-age rule because the install exempts them", async () => {
    // A project that doesn't exempt them, against the same registry.
    const bare = join(home, "bare");
    await mkdir(bare);
    await writeFile(
      join(bare, "package.json"),
      JSON.stringify({
        private: true,
        dependencies: {
          "@robkit/input": registry.versions.get("@robkit/input"),
        },
      }),
    );

    await expect(run("pnpm", ["install"], { cwd: bare, env })).rejects.toThrow(
      "ERR_PNPM_NO_MATURE_MATCHING_VERSION",
    );
    // The install's own exemption covered every package, so pnpm added none.
    const settings = parse(
      await readFile(join(dir, "pnpm-workspace.yaml"), "utf8"),
    ) as { minimumReleaseAgeExclude: unknown };
    expect(settings.minimumReleaseAgeExclude).toEqual([
      "@robkit/*",
      "create-robkit",
    ]);
    // Read as the core app finds it. pnpm's own folder for it is named after
    // its peers as well as its version, and those change with what npm serves.
    const core: unknown = JSON.parse(
      await readFile(
        join(dir, "apps/core/node_modules/@robkit/core/package.json"),
        "utf8",
      ),
    );
    expect(core).toMatchObject({
      name: "@robkit/core",
      version: registry.versions.get("@robkit/core"),
    });
  });

  it.each(["lint", "typecheck", "test", "build"])(
    "passes its own %s, for an app on every stack",
    { timeout: 600_000 },
    async (script) => {
      await expect(
        run("pnpm", ["run", script], { cwd: dir, env }),
      ).resolves.toBeTypeOf("string");
    },
  );

  it("writes vendor/robkit/go with the first Go app robkit add gives it", async () => {
    expect(hadGoModule).toBe(false);
    expect(
      await readFile(join(dir, "vendor/robkit/go/go.mod"), "utf8"),
    ).toContain(`module ${robkitModule}\n`);
  });

  it("builds a Go app against vendor/robkit/go, with no GOFLAGS, and with no module proxy once its other modules are cached", async () => {
    const app = join(dir, "apps/gopher");

    await run("go", ["build", "./..."], { cwd: app, env });
    await run("go", ["build", "./..."], {
      cwd: app,
      env: { ...env, GOPROXY: "off" },
    });
    const listed = await run("go", ["list", "-m", robkitModule], {
      cwd: app,
      env,
    });

    expect(listed.trim()).toMatch(
      new RegExp(`^${robkitModule} \\S+ => \\.\\./\\.\\./vendor/robkit/go$`),
    );
  });

  it("writes vendor/robkit/go for a Go example, which builds against it", async () => {
    const version = registry.versions.get("create-robkit");
    await run(
      "npm",
      [
        "create",
        `robkit@${String(version)}`,
        "go-install",
        "--",
        "--stack",
        "go",
        "--no-install",
      ],
      { cwd: home, env },
    );
    const example = join(home, "go-install/apps/example");

    // Its other modules are in the cache from the Go app above.
    await run("go", ["build", "./..."], {
      cwd: example,
      env: { ...env, GOPROXY: "off" },
    });
    const listed = await run("go", ["list", "-m", robkitModule], {
      cwd: example,
      env,
    });

    expect(listed.trim()).toMatch(/ => \.\.\/\.\.\/vendor\/robkit\/go$/);
  });

  // robkit-dev, robkit-core serve, robkit-migrate and robkit() all come from
  // installed packages here, not a checkout. Nothing else runs that path.
  describe("pnpm dev", () => {
    const dev = useDevStack({ name: "registry", dir: () => dir });

    it("brings up the hub and the example, which answers the owner once signed in", async () => {
      await dev.claimed();

      const journey = await ownerJourney(dev.journey());

      expect([journey.signedInAt, journey.heading]).toEqual([
        dev.at(exampleSlug),
        "Signed in as the owner",
      ]);
      expect(journey.viewerId).toBe(journey.ownerId);
    });
  });
});
