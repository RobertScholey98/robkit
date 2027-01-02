import { execFile } from "node:child_process";
import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { matchesGlob } from "node:path/posix";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  defaultChoices,
  readyStackOptions,
  readyStacks,
  type Choices,
  type Stack,
} from "./choices.ts";
import { layerRule } from "./check.ts";
import {
  appFiles,
  generateInstall,
  readFolder,
  stackTemplate,
  type Files,
} from "./generate.ts";
import { robkitVersion } from "./test/robkit-version.ts";

const run = promisify(execFile);

function json(files: Files, path: string): unknown {
  return JSON.parse(files.get(path) ?? "null");
}

function workspace(files: Files) {
  return parse(files.get("pnpm-workspace.yaml") ?? "", {
    schema: "failsafe",
  }) as {
    catalog: Record<string, string>;
    overrides?: Record<string, string>;
  };
}

const honoExample: Choices = { exampleStack: "react-hono" };

/** The files the generator writes itself, rather than copying from a template. */
const rendered = [
  "apps/example/package.json",
  "package.json",
  "pnpm-workspace.yaml",
  "robkit.json",
];

/** Where an install keeps the copy of robkit's lint policy. */
const lintPolicyDir = "tooling/eslint/";

describe("generateInstall", () => {
  it.each<[string, Choices]>([
    ["the default", defaultChoices],
    ["the Hono example", honoExample],
  ])(
    "copies every file of the base and the example's stack whole into %s install",
    async (_, choices) => {
      const files = await generateInstall(choices);
      const base = await readFolder(
        fileURLToPath(new URL("../templates/base/", import.meta.url)),
      );
      const stack = await stackTemplate(choices.exampleStack);
      const templates: Files = new Map([
        ...base,
        ...[...stack].map(
          ([path, text]) => [`apps/example/${path}`, text] as const,
        ),
      ]);

      // Every file is a template's, one the generator writes, or robkit's
      // lint policy, which the next test checks.
      const policy = [...files.keys()].filter((path) =>
        path.startsWith(lintPolicyDir),
      );
      expect([...files.keys()].sort()).toEqual(
        [...new Set([...templates.keys(), ...rendered, ...policy])].sort(),
      );
      for (const [path, text] of templates) {
        if (!rendered.includes(path)) expect(files.get(path), path).toBe(text);
      }
    },
  );

  it("copies robkit's lint policy whole: policy.js and what it imports, nothing else", async () => {
    const files = await generateInstall(defaultChoices);
    const policy = new Map(
      [...files]
        .filter(([path]) => path.startsWith(lintPolicyDir))
        .map(([path, text]) => [path.slice(lintPolicyDir.length), text]),
    );
    const imported = new Set(
      [...policy.values()].flatMap((text) =>
        [...text.matchAll(/from "\.\/([\w.-]+\.js)"/g)].flatMap(([, name]) =>
          name === undefined ? [] : [name],
        ),
      ),
    );

    expect(policy.has("policy.js")).toBe(true);
    // Nothing a copied file imports is missing, and nothing else is copied.
    expect([...imported].filter((name) => !policy.has(name))).toEqual([]);
    expect(
      [...policy.keys()].filter(
        (name) => name !== "policy.js" && !imported.has(name),
      ),
    ).toEqual([]);
    for (const [name, text] of policy) {
      const robkits = await readFile(
        new URL(`../../../tooling/eslint/${name}`, import.meta.url),
        "utf8",
      );
      expect(text, name).toBe(robkits.replaceAll("\r\n", "\n"));
    }
  });

  it("records the example's stack in robkit.json", async () => {
    const start = await generateInstall(defaultChoices);
    const hono = await generateInstall(honoExample);

    expect(start.get("robkit.json")).toBe('{ "exampleStack": "start" }\n');
    expect(hono.get("robkit.json")).toBe('{ "exampleStack": "react-hono" }\n');
  });

  it("names robkit's own pnpm in the root package.json", async () => {
    const files = await generateInstall(defaultChoices);
    const robkit = JSON.parse(
      await readFile(new URL("../../../package.json", import.meta.url), "utf8"),
    ) as { packageManager: string };

    expect(json(files, "package.json")).toMatchObject({
      packageManager: robkit.packageManager,
    });
  });

  it("keeps pnpm's settings from the template, adding the catalog", async () => {
    const files = await generateInstall(defaultChoices);
    const settings = parse(files.get("pnpm-workspace.yaml") ?? "") as Record<
      string,
      unknown
    >;

    expect(Object.keys(settings)).toEqual([
      "packages",
      "catalogMode",
      "minimumReleaseAgeExclude",
      "allowBuilds",
      "overrides",
      "catalog",
    ]);
    expect(settings).toMatchObject({
      packages: ["apps/*", "packages/*", "tooling/*"],
      catalogMode: "strict",
      allowBuilds: { esbuild: false },
      overrides: { "styled-jsx>@babel/core": "-" },
    });
  });

  it("catalogs every dependency a manifest takes from the catalog", async () => {
    const files = await generateInstall(defaultChoices);
    const { catalog } = workspace(files);
    const fromCatalog = [...files]
      .filter(([path]) => path.endsWith("package.json"))
      .flatMap(([, text]) => {
        const manifest = JSON.parse(text) as Record<
          string,
          Record<string, string> | undefined
        >;
        return [manifest.dependencies, manifest.devDependencies].flatMap(
          (deps) =>
            Object.entries(deps ?? {}).flatMap(([name, spec]) =>
              spec === "catalog:" ? [name] : [],
            ),
        );
      });

    expect(fromCatalog.filter((name) => !(name in catalog))).toEqual([]);
  });

  it("names the example app's manifest after it, keeping its stack's", async () => {
    const files = await generateInstall(defaultChoices);
    const stack = await stackTemplate("start");

    expect(json(files, "apps/example/package.json")).toEqual({
      name: "@internal/example-app",
      ...(JSON.parse(stack.get("package.json") ?? "") as object),
      robkit: { icon: "📦" },
    });
  });

  it("adds the example app on the stack asked for", async () => {
    const start = await generateInstall(defaultChoices);
    const hono = await generateInstall(honoExample);

    expect(start.has("apps/example/src/routes/index.tsx")).toBe(true);
    expect(start.has("apps/example/src/server.tsx")).toBe(false);
    expect(hono.has("apps/example/src/server.tsx")).toBe(true);
    expect(hono.has("apps/example/src/routes/index.tsx")).toBe(false);
    expect(json(hono, "apps/example/package.json")).toMatchObject({
      name: "@internal/example-app",
      dependencies: { "@robkit/hono": "catalog:" },
    });
  });

  it("gives the example app the icon robkit add gives an app by default", async () => {
    const files = await generateInstall(defaultChoices);

    expect(json(files, "apps/example/package.json")).toMatchObject({
      robkit: { icon: "📦" },
    });
  });

  it("states each rule robkit check enforces in the root AGENTS.md", async () => {
    const files = await generateInstall(defaultChoices);
    const agents = files.get("AGENTS.md") ?? "";

    for (const { rule } of layerRule) {
      const stated = rule.replace(/^Layer rule: (.)/, (_, first: string) =>
        first.toUpperCase(),
      );
      expect(agents).toContain(`- ${stated}`);
    }
    expect(files.get("CLAUDE.md")).toBe("@AGENTS.md\n");
  });

  it("writes a CI job that deploys main once its checks pass", async () => {
    const files = await generateInstall(defaultChoices);
    const workflow = parse(files.get(".github/workflows/ci.yml") ?? "") as {
      jobs: Record<
        string,
        {
          if?: string;
          needs?: string;
          steps: { run?: string; env?: Record<string, string> }[];
        }
      >;
    };

    const deploy = workflow.jobs.deploy;

    expect(deploy?.needs).toBe("check");
    expect(deploy?.if).toBe(
      "github.event_name == 'push' && github.ref == 'refs/heads/main'",
    );
    expect(deploy?.steps.flatMap((step) => step.run ?? [])).toEqual([
      "pnpm install --frozen-lockfile",
      "pnpm robkit deploy",
    ]);
    // robkit deploy sets turbo's base from each application's record.
    expect(Object.keys(deploy?.steps.at(-1)?.env ?? {})).toEqual([
      "COOLIFY_URL",
      "COOLIFY_TOKEN",
      "CF_ACCESS_CLIENT_ID",
      "CF_ACCESS_CLIENT_SECRET",
    ]);
  });

  it("cancels a run in progress for a pull request, never for main", async () => {
    const files = await generateInstall(defaultChoices);
    type Concurrency = Record<string, unknown>;
    const workflow = parse(files.get(".github/workflows/ci.yml") ?? "") as {
      concurrency?: Concurrency;
      jobs: Record<string, { concurrency?: Concurrency }>;
    };

    expect(workflow.concurrency?.["cancel-in-progress"]).toBe(
      "${{ github.event_name == 'pull_request' }}",
    );
    expect(workflow.jobs.deploy?.concurrency?.["cancel-in-progress"]).toBe(
      false,
    );
  });

  it("writes a CI workflow that installs, then runs the install's own scripts", async () => {
    const files = await generateInstall(defaultChoices);
    const workflow = parse(files.get(".github/workflows/ci.yml") ?? "") as {
      jobs: Record<string, { steps: { run?: string }[] }>;
    };
    const { scripts } = json(files, "package.json") as {
      scripts: Record<string, string>;
    };

    const runs = workflow.jobs.check?.steps.flatMap((step) => step.run ?? []);

    expect(runs).toEqual([
      "pnpm install --frozen-lockfile",
      "pnpm lint",
      "pnpm run --if-present format:check",
      "pnpm typecheck",
      "pnpm test",
      "pnpm build",
    ]);
    expect(Object.keys(scripts)).toEqual(
      expect.arrayContaining([
        "lint",
        "format:check",
        "typecheck",
        "test",
        "build",
      ]),
    );
  });

  it("lints with robkit check, then ESLint, then each app's own lint, such as gofmt", async () => {
    const files = await generateInstall(defaultChoices);

    expect(json(files, "package.json")).toMatchObject({
      scripts: { lint: "robkit check && eslint . && turbo run lint" },
    });
    expect(json(files, "turbo.json")).toMatchObject({
      tasks: { lint: {} },
    });
  });

  /** The Go release a step or stage of the install sets up. */
  const goVersionIn = (text: string, pattern: RegExp) =>
    pattern.exec(text)?.[1];

  it("sets up Go in its CI's checks only when an app has a go.mod, at the release its images build with", async () => {
    const files = await generateInstall(defaultChoices);
    const workflow = parse(files.get(".github/workflows/ci.yml") ?? "") as {
      jobs: Record<
        string,
        {
          steps: {
            if?: string;
            uses?: string;
            with?: Record<string, string>;
          }[];
        }
      >;
    };

    const setUpGo = workflow.jobs.check?.steps.find((step) =>
      step.uses?.startsWith("actions/setup-go@"),
    );

    expect(setUpGo).toEqual({
      if: "hashFiles('apps/*/go.mod') != ''",
      uses: "actions/setup-go@b7ad1dad31e06c5925ef5d2fc7ad053ef454303e",
      with: {
        "go-version": goVersionIn(
          files.get("Dockerfile") ?? "",
          /go\.dev\/dl\/go([\d.]+)\.linux/,
        ),
        "cache-dependency-path": "apps/*/go.sum",
      },
    });
  });

  it("builds a Go app's server in its image, fetching Go only for an app with a go.mod", async () => {
    const files = await generateInstall(defaultChoices);
    const dockerfile = files.get("Dockerfile") ?? "";

    expect(dockerfile).toContain("FROM node:24-alpine AS go");
    expect(dockerfile).toMatch(/if \[ -f [^\]]*go\.mod \]; then/);
    expect(dockerfile).toContain("sha256sum -c -");
    expect(dockerfile).toContain("COPY --from=go /usr/local/go /usr/local/go");
    // The runtime is the same for every app: a shell runs the start script,
    // since `node --run` passes no signal on. The production test proves
    // that `docker stop` reaches the server.
    expect(dockerfile).toMatch(
      /\nCMD \["\/bin\/sh", "-c", "exec \/bin\/sh -c \\"\$\(node -p 'require\(\\"\.\/package\.json\\"\)\.scripts\.start'\)\\""\]\n$/,
    );
  });

  // The Node stacks' scripts run under cmd.exe on Windows, where `exec`
  // would end them. The Dockerfile, on Linux only, holds the shell syntax.
  it("puts exec in no template's package.json script", async () => {
    const templates = fileURLToPath(new URL("../templates/", import.meta.url));
    const files = await readFolder(templates);
    const manifests = [...files].filter(([path]) =>
      path.endsWith("package.json"),
    );

    expect(manifests.length).toBeGreaterThan(5);
    const withExec = manifests.flatMap(([path, text]) =>
      Object.entries(
        (JSON.parse(text) as { scripts?: Record<string, string> }).scripts ??
          {},
      )
        .filter(([, script]) => /(^|[\s;&|(])exec\s/.test(script))
        .map(([name]) => `${path}: ${name}`),
    );
    expect(withExec).toEqual([]);
  });

  // What robkit adds to Vite and Next is in @robkit/vite and @robkit/next,
  // so a config holds only the app's own settings.
  it("sets every app's dev server up with robkit's packages, reading no setting itself", async () => {
    const templates = fileURLToPath(new URL("../templates/", import.meta.url));
    const files = await readFolder(templates);
    const configs = [...files].filter(([path]) =>
      /(^|\/)(vite|vitest|next)\.config\.ts$/.test(path),
    );
    // The two stacks whose server Vite builds take its layout from serve.
    const serverBuilds = [
      "stacks/express/vite.config.ts",
      "stacks/react-hono/vite.config.ts",
    ];
    const call = (path: string) =>
      path.endsWith("next.config.ts")
        ? "export default withRobkit();"
        : path.endsWith("hub/vite.config.ts")
          ? "robkit({ guarded: false })"
          : serverBuilds.includes(path)
            ? 'robkit({ serve: "src/serve.ts" })'
            : "robkit()";

    expect(configs.map(([path]) => path).sort()).toEqual([
      "base/apps/admin/vite.config.ts",
      "base/apps/hub/vite.config.ts",
      "base/apps/hub/vitest.config.ts",
      "stacks/express/vite.config.ts",
      "stacks/go/vite.config.ts",
      "stacks/next/next.config.ts",
      "stacks/react-hono/vite.config.ts",
      "stacks/react-spa/vite.config.ts",
      "stacks/start/vite.config.ts",
    ]);
    expect(
      configs.flatMap(([path, text]) =>
        text.includes("@robkit/input") || text.includes("process.env")
          ? [path]
          : [],
      ),
    ).toEqual([]);
    expect(
      configs.flatMap(([path, text]) =>
        path.endsWith("vitest.config.ts") || text.includes(call(path))
          ? []
          : [path],
      ),
    ).toEqual([]);
    expect(
      serverBuilds.filter((path) => files.get(path)?.includes("build:")),
    ).toEqual([]);
  });

  it("lists robkit's dev wiring where each app's image leaves Vite out and keeps Next's config", async () => {
    const templates = fileURLToPath(new URL("../templates/", import.meta.url));
    const files = await readFolder(templates);
    const manifest = (path: string) =>
      JSON.parse(files.get(path) ?? "{}") as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
    const viteApps = [
      "base/apps/admin",
      "base/apps/hub",
      "stacks/express",
      "stacks/go",
      "stacks/react-hono",
      "stacks/react-spa",
      "stacks/start",
    ];

    for (const app of viteApps) {
      const { dependencies = {}, devDependencies = {} } = manifest(
        `${app}/package.json`,
      );
      expect(devDependencies["@robkit/vite"], app).toBe("catalog:");
      expect(dependencies, app).not.toHaveProperty("@robkit/vite");
      expect(dependencies, app).not.toHaveProperty("vite");
    }
    // Next loads next.config.ts in production too.
    const next = manifest("stacks/next/package.json");
    expect(next.dependencies?.["@robkit/next"]).toBe("catalog:");
    expect(next.devDependencies).not.toHaveProperty("@robkit/next");
  });

  // What every server does is in the adapter, so serve.ts holds only what
  // the owner might change: what it serves, and code before the call.
  it.each([
    [
      "stacks/react-hono/src/serve.ts",
      [
        'import { serve } from "@robkit/hono/serve";',
        'import server from "./server.tsx";',
        "serve(server);",
      ],
    ],
    [
      "stacks/react-spa/src/serve.ts",
      [
        'import { serve } from "@robkit/hono/serve";',
        'import server from "./server.ts";',
        "serve(server);",
      ],
    ],
    [
      "stacks/express/src/serve.ts",
      [
        'import { serve } from "@robkit/express/serve";',
        'import server from "./server.tsx";',
        "serve(server);",
      ],
    ],
    [
      "stacks/start/src/serve.ts",
      ['import { serve } from "@robkit/start/serve";', "await serve();"],
    ],
    [
      "stacks/next/src/serve.ts",
      ['import { serve } from "@robkit/next/serve";', "await serve();"],
    ],
    [
      "base/apps/admin/src/serve.ts",
      [
        'import { serve } from "@robkit/hono/serve";',
        'import admin from "./server.ts";',
        'serve(admin, { assets: "dist/client/assets", name: "admin" });',
      ],
    ],
  ])(
    "gives %s one import of a serve function, the app, and one call",
    async (path, code) => {
      const templates = fileURLToPath(
        new URL("../templates/", import.meta.url),
      );
      const text = (await readFolder(templates)).get(path) ?? "";

      expect(
        text.split("\n").filter((line) => line && !line.startsWith("//")),
      ).toEqual(code);
    },
  );

  // The adapters read HOST and PORT, so a stack's own files never do.
  it("gives no stack a file that imports @robkit/input, or a manifest that lists it", async () => {
    const templates = fileURLToPath(new URL("../templates/", import.meta.url));
    const files = await readFolder(templates);

    expect(
      [...files]
        .filter(
          ([path, text]) =>
            path.startsWith("stacks/") && text.includes("@robkit/input"),
        )
        .map(([path]) => path),
    ).toEqual([]);
  });

  // The hub is a built page, so its image holds @robkit/serve and what it
  // runs on: no build tool, and nothing from the guard.
  it("serves the hub with servePage() alone", async () => {
    const templates = fileURLToPath(new URL("../templates/", import.meta.url));
    const files = await readFolder(templates);
    const manifest = JSON.parse(
      files.get("base/apps/hub/package.json") ?? "{}",
    ) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };

    expect(files.get("base/apps/hub/serve.ts")).toBe(
      'import { servePage } from "@robkit/serve";\n\nservePage({ name: "hub" });\n',
    );
    expect(manifest.dependencies).toEqual({ "@robkit/serve": "catalog:" });
    // The page imports @robkit/input/addresses, which Vite bundles.
    expect(manifest.devDependencies?.["@robkit/input"]).toBe("catalog:");
  });

  it("tells the root AGENTS.md about each dev tool", async () => {
    const files = await generateInstall(defaultChoices);
    const agents = files.get("AGENTS.md") ?? "";

    expect(agents).toContain("\n## Dev tools\n\n");
    for (const tool of ["ESLint and Prettier", "Vitest", "Husky"]) {
      expect(agents, tool).toContain(`- **${tool}`);
    }
  });

  describe("with Husky", () => {
    it("sets up a pre-commit hook that runs lint-staged as the install installs", async () => {
      const files = await generateInstall(defaultChoices);

      expect(files.get(".husky/pre-commit")).toBe("pnpm exec lint-staged\n");
      expect(json(files, "package.json")).toMatchObject({
        scripts: { postinstall: "husky || true" },
        devDependencies: { husky: "catalog:", "lint-staged": "catalog:" },
      });
      expect(workspace(files).catalog).toMatchObject({
        husky: "9.1.7",
        "lint-staged": "17.6.0",
      });
    });

    it("checks the layer rule before each commit, and ESLint and Prettier the staged files", async () => {
      const files = await generateInstall(defaultChoices);
      const config = files.get("lint-staged.config.js");

      expect(config).toContain('() => "robkit check"');
      expect(config).toContain("eslint --fix");
      expect(config).toContain("prettier --write");
      expect(config).toContain('"!(vendor)/**/*.go": "gofmt -w"');
    });
  });

  it("writes each test beside the code it covers, run by Vitest", async () => {
    const files = await generateInstall(defaultChoices);
    const isTestFile = (path: string) =>
      /\.test\.tsx?$|(^|\/)vitest\.config\.ts$/.test(path);

    expect([...files.keys()].filter(isTestFile)).toEqual(
      expect.arrayContaining([
        "apps/hub/vitest.config.ts",
        "apps/hub/src/core-api.test.ts",
        "packages/core-client/src/call-core.test.ts",
      ]),
    );
    expect(json(files, "apps/hub/package.json")).toMatchObject({
      scripts: { test: "vitest run" },
      devDependencies: { vitest: "catalog:" },
    });
  });

  it("pins every catalog dependency at robkit's version", async () => {
    const { catalog, overrides } = workspace(
      await generateInstall(defaultChoices),
    );

    expect(catalog).toMatchObject({
      "@robkit/core": robkitVersion,
      "@robkit/dev": robkitVersion,
      "@robkit/start": robkitVersion,
      "@tanstack/react-start": "1.169.4",
      "create-robkit": robkitVersion,
      "drizzle-orm": "0.45.4",
      hono: "4.13.14",
      prettier: "3.9.10",
    });
    // Only what the install uses: robkit's own tooling stays out.
    expect(catalog).not.toHaveProperty("@clack/prompts");
    expect(catalog).not.toHaveProperty("playwright");
    // Only the one that keeps Babel out of a Next.js app's image.
    expect(overrides).toEqual({ "styled-jsx>@babel/core": "-" });
  });

  it("exempts every robkit package from pnpm's release-age rule, and nothing else", async () => {
    const settings = workspace(await generateInstall(defaultChoices)) as {
      catalog: Record<string, string>;
      minimumReleaseAgeExclude?: string[];
    };
    const exempt = settings.minimumReleaseAgeExclude ?? [];
    const isExempt = (name: string) =>
      exempt.some((pattern) => matchesGlob(name, pattern));
    const names = Object.keys(settings.catalog);

    expect(exempt).toEqual(["@robkit/*", "create-robkit"]);
    expect(names.filter(isExempt)).toEqual(
      names.filter(
        (name) => name.startsWith("@robkit/") || name === "create-robkit",
      ),
    );
    expect(names.filter(isExempt)).toContain("@robkit/core");
  });

  it("catalogs every stack robkit add offers, not only the example's", async () => {
    const { catalog } = workspace(await generateInstall(honoExample));

    expect(catalog).toMatchObject({
      "@robkit/express": robkitVersion,
      "@robkit/next": robkitVersion,
      "@robkit/start": robkitVersion,
      "@tailwindcss/postcss": "4.3.3",
      "@tanstack/react-start": "1.169.4",
      "@types/express": "5.0.6",
      express: "5.3.0",
      next: "16.4.5",
    });
  });

  it("links the @robkit packages to this checkout when asked", async () => {
    const { overrides } = workspace(
      await generateInstall(defaultChoices, { link: true }),
    );
    const checkout = fileURLToPath(new URL("../../../", import.meta.url));
    const at = (dir: string) =>
      `link:${checkout.replaceAll("\\", "/")}packages/${dir}`;

    expect(overrides).toEqual({
      "@robkit/core": at("core"),
      "@robkit/dev": at("dev"),
      "@robkit/drizzle": at("drizzle"),
      "@robkit/express": at("express"),
      "@robkit/guard": at("guard"),
      "@robkit/hono": at("hono"),
      "@robkit/input": at("input"),
      "@robkit/next": at("next"),
      // No manifest names it: it arrives behind @robkit/core.
      "@robkit/provision": at("provision"),
      "@robkit/react": at("react"),
      "@robkit/serve": at("serve"),
      "@robkit/session": at("session"),
      "@robkit/start": at("start"),
      "@robkit/vite": at("vite"),
      "create-robkit": at("create-robkit"),
      "styled-jsx>@babel/core": "-",
      // The checkout's drizzle-orm has none to pair with.
      "drizzle-orm>@opentelemetry/api": "-",
    });
  });

  it("leaves drizzle-orm its optional peers in an install that isn't linked", async () => {
    const { overrides } = workspace(await generateInstall(defaultChoices));

    expect(overrides).toEqual({ "styled-jsx>@babel/core": "-" });
  });

  it("starts a linked install from this checkout's lockfile, and any other from none", async () => {
    const lockfile = await readFile(
      new URL("../../../pnpm-lock.yaml", import.meta.url),
      "utf8",
    );

    const linked = await generateInstall(defaultChoices, { link: true });
    const fromNpm = await generateInstall(defaultChoices);

    expect(linked.get("pnpm-lock.yaml")).toBe(lockfile);
    expect(fromNpm.has("pnpm-lock.yaml")).toBe(false);
  });

  it("points a Go app's go.mod at robkit's Go module: the checkout's under --link, vendor/robkit/go otherwise", async () => {
    const goExample: Choices = { exampleStack: "go" };
    const checkout = fileURLToPath(
      new URL("../../../", import.meta.url),
    ).replaceAll("\\", "/");

    const linked = await generateInstall(goExample, { link: true });
    const plain = await generateInstall(goExample);

    expect(linked.get("apps/example/go.mod")).toContain(
      `\nreplace github.com/RobertScholey98/robkit/go => ${checkout}go\n`,
    );
    expect(plain.get("apps/example/go.mod")).toContain(
      "\nreplace github.com/RobertScholey98/robkit/go => ../../vendor/robkit/go\n",
    );
  });

  it("writes robkit's Go module to vendor/robkit/go with a Go example, but not under --link", async () => {
    const goExample: Choices = { exampleStack: "go" };
    const vendored = (files: Files) =>
      [...files.keys()].filter((path) => path.startsWith("vendor/"));

    const plain = await generateInstall(goExample);
    const linked = await generateInstall(goExample, { link: true });
    const noGo = await generateInstall(defaultChoices);

    expect(vendored(plain)).toEqual(
      expect.arrayContaining([
        "vendor/robkit/go/go.mod",
        "vendor/robkit/go/session/guarded.go",
      ]),
    );
    expect(vendored(plain).filter((path) => path.endsWith("_test.go"))).toEqual(
      [],
    );
    expect(plain.get("vendor/robkit/go/go.mod")).toContain(
      "module github.com/RobertScholey98/robkit/go\n",
    );
    expect(vendored(linked)).toEqual([]);
    expect(vendored(noGo)).toEqual([]);
  });

  it("has a README whose every pnpm command is pnpm install or one of the install's scripts", async () => {
    const files = await generateInstall(defaultChoices);
    const readme = files.get("README.md") ?? "";
    const { scripts } = json(files, "package.json") as {
      scripts: Record<string, string>;
    };

    const named = [...readme.matchAll(/^pnpm ([\w:-]+)/gm)].map(
      ([, script]) => script ?? "",
    );

    expect(named).toEqual(
      expect.arrayContaining(["dev", "robkit", "lint", "test", "install"]),
    );
    expect(
      named.filter((script) => script !== "install" && !(script in scripts)),
    ).toEqual([]);
    expect(readme).toContain("## Commands\n");
    expect(readme).toContain("docker compose down --volumes\n");
  });

  it("restores the dotfiles npm would drop", async () => {
    const files = await generateInstall(defaultChoices);

    expect(files.get(".gitignore")).toContain("node_modules/");
    expect(files.has("gitignore")).toBe(false);
  });

  /** A `.env` file in every place one goes, and the one that is committed. */
  const envFiles = [
    ".env",
    ".env.local",
    "apps/notes/.env",
    "apps/notes/.env.local",
    "apps/notes/.env.production",
  ];
  const examples = [".env.example", "apps/notes/.env.example"];

  it("keeps every .env out of git, in every folder, but .env.example", async () => {
    const files = await generateInstall(defaultChoices);
    const repo = await mkdtemp(join(tmpdir(), "robkit-gitignore-"));
    await run("git", ["init", "-q"], { cwd: repo });
    await writeFile(join(repo, ".gitignore"), files.get(".gitignore") ?? "");

    // It prints each path git ignores.
    const { stdout } = await run(
      "git",
      ["check-ignore", ...envFiles, ...examples],
      { cwd: repo },
    );

    expect(stdout.split("\n").filter(Boolean)).toEqual(envFiles);
  });

  it("keeps every .env out of an image, in every folder, but .env.example", async () => {
    const files = await generateInstall(defaultChoices);
    const patterns = (files.get(".dockerignore") ?? "")
      .split("\n")
      .filter((line) => line && !line.startsWith("#"));
    // Docker's rules: each pattern matches from the build's root, the
    // last one that matches decides, and a ! pattern keeps the file.
    const leftOut = (path: string) =>
      patterns.reduce(
        (out, pattern) =>
          matchesGlob(path, pattern.replace(/^!/, ""))
            ? !pattern.startsWith("!")
            : out,
        false,
      );

    expect([...envFiles, ...examples].filter(leftOut)).toEqual(envFiles);
  });

  it("has a template folder for every stack robkit can make", async () => {
    for (const stack of readyStacks) {
      const dir = new URL(`../templates/stacks/${stack}/`, import.meta.url);
      expect((await stat(dir)).isDirectory(), stack).toBe(true);
    }
  });

  /** How each stack's handlers read who is asking, and core's address. */
  const serverOn = {
    start: { viewer: "context.viewer", core: "process.env.ROBKIT_CORE_URL" },
    "react-hono": {
      viewer: "c.var.viewer",
      core: "process.env.ROBKIT_CORE_URL",
    },
    "react-spa": {
      viewer: "c.var.viewer",
      core: "process.env.ROBKIT_CORE_URL",
    },
    express: {
      viewer: "res.locals.viewer",
      core: "process.env.ROBKIT_CORE_URL",
    },
    next: { viewer: "await viewer()", core: "process.env.ROBKIT_CORE_URL" },
    go: {
      viewer: "session.ViewerFrom(r.Context())",
      core: 'os.Getenv("ROBKIT_CORE_URL")',
    },
  } satisfies Record<Stack, { viewer: string; core: string }>;

  /** The stacks whose apps take robkit's Drizzle files for their database. */
  const drizzleStacks = readyStackOptions
    .filter((stack) => !("ownsDatabase" in stack))
    .map((stack) => stack.value);

  it.each(readyStacks.map((stack) => [stack, serverOn[stack]] as const))(
    "gives a %s app an AGENTS.md for its stack and database, which CLAUDE.md points at",
    async (stack, { viewer, core }) => {
      const files = await stackTemplate(stack);
      const agents = files.get("AGENTS.md") ?? "";

      // How to read the viewer, call core and add a migration.
      expect(agents).toContain(`read who is asking as \`${viewer}\``);
      expect(agents).toContain(`over HTTP from the server at \`${core}\``);
      expect(agents).toContain("## The database");
      expect(files.get("CLAUDE.md")).toBe("@AGENTS.md\n");
    },
  );

  it.each(drizzleStacks)(
    "lays Drizzle's app files over a %s app",
    async (stack) => {
      const files = await stackTemplate(stack);
      const manifest = JSON.parse(files.get("package.json") ?? "{}") as {
        scripts: Record<string, string>;
        dependencies: Record<string, string>;
      };

      expect(files.has("src/migrate.ts")).toBe(false);
      expect(files.get("src/database.ts")).toBe(
        `import { appDatabase } from "@robkit/drizzle";
import * as schema from "./schema.ts";

export const database = appDatabase(schema);
`,
      );
      expect(files.has("src/visits.ts")).toBe(true);
      expect(files.has("drizzle/0000_init.sql")).toBe(true);
      expect(manifest.scripts.migrate).toBe("robkit-migrate");
      expect(manifest.dependencies["@robkit/drizzle"]).toBe("catalog:");
      expect(manifest.dependencies["drizzle-orm"]).toBe("catalog:");
      expect(manifest.dependencies.postgres).toBe("catalog:");
      expect(manifest.scripts.start).toMatch(/^node --run migrate && /);
      expect(files.get("AGENTS.md")).toContain(
        "The `migrate` script runs `robkit-migrate`, from `@robkit/drizzle`",
      );
    },
  );

  it("keeps Drizzle out of the Go app, which owns its migrations", async () => {
    const files = await stackTemplate("go");
    const manifest = JSON.parse(files.get("package.json") ?? "{}") as {
      devDependencies: Record<string, string>;
    };

    expect(drizzleStacks).not.toContain("go");
    expect([...files.keys()].filter((path) => /drizzle/i.test(path))).toEqual(
      [],
    );
    expect(manifest.devDependencies).not.toHaveProperty("drizzle-orm");
    expect(files.get("migrations/0001_init.sql")).toContain(
      "create table visit",
    );
    expect(files.get("migrate.go")).toContain("//go:embed migrations/*.sql");
    expect(files.get("go.mod")).toContain("github.com/jackc/pgx/v5");
  });

  it("maps a Go app's scripts to Go's tools, and runs nothing from node_modules in production", async () => {
    const files = await stackTemplate("go");
    const manifest = JSON.parse(files.get("package.json") ?? "{}") as {
      scripts: Record<string, string>;
      dependencies?: Record<string, string>;
    };

    expect(manifest.scripts).toEqual({
      dev: "go run . dev",
      typecheck: "go vet ./... && tsc",
      lint: "gofmt -d .",
      test: "go test ./... && vitest run",
      build: "vite build && go build -o dist/server .",
      start: "./dist/server migrate && ./dist/server",
      migrate: "go run . migrate",
    });
    // The image installs only dependencies, and the binary needs none.
    expect(manifest.dependencies).toBeUndefined();
  });

  it("gives every install packages/ui, and draws the hub and admin with it", async () => {
    const kit = await generateInstall(defaultChoices);
    // Vite bundles the kit into the hub, so it is a build-time package.
    const hub = json(kit, "apps/hub/package.json") as {
      devDependencies: Record<string, string>;
    };
    const { catalog } = workspace(kit);

    expect(kit.has("packages/ui/src/components/ui/button.tsx")).toBe(true);
    // Only the install: each stack's files stay out of it.
    expect(
      [...kit.keys()].filter(
        (path) =>
          !/^(?:apps|packages|tooling|docs|\.github|\.husky)\/|^[^/]+$/.test(
            path,
          ),
      ),
    ).toEqual([]);
    expect(kit.get("apps/hub/src/ui.tsx")).toContain(
      'from "@internal/ui/components/ui/button"',
    );
    expect(kit.get("apps/admin/src/client/ui.tsx")).toContain(
      'from "@internal/ui/components/ui/checkbox"',
    );
    expect(hub.devDependencies["@internal/ui"]).toBe("workspace:*");
    expect(kit.get("apps/example/src/styles.css")).toContain(
      "@internal/ui/styles.css",
    );
    expect(catalog).toMatchObject({
      "@base-ui/react": "1.9.0",
      shadcn: "4.23.0",
    });
  });

  it("builds images without Corepack, from a pruned frozen install", async () => {
    const files = await generateInstall(defaultChoices);
    const dockerfile = files.get("Dockerfile") ?? "";

    expect(dockerfile.toLowerCase()).not.toMatch(/^run .*corepack/m);
    expect(dockerfile).toContain("turbo prune");
    expect(dockerfile).toContain("pnpm install --frozen-lockfile");
  });

  it("gives the example app its stack's agent files", async () => {
    const files = await generateInstall(defaultChoices);
    const template = await stackTemplate("start");

    expect(files.get("apps/example/AGENTS.md")).toBe(template.get("AGENTS.md"));
    expect(files.get("apps/example/CLAUDE.md")).toBe("@AGENTS.md\n");
  });
});

describe("appFiles", () => {
  // Where each stack's page sets its title and viewport, as written there.
  const pages: Record<
    Stack,
    { file: string; title: string; viewport: string }
  > = {
    "react-hono": {
      file: "src/routes.tsx",
      title: "<title>notes</title>",
      viewport:
        '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    },
    "react-spa": {
      file: "index.html",
      title: "<title>notes</title>",
      viewport:
        '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    },
    express: {
      file: "src/routes.tsx",
      title: "<title>notes</title>",
      viewport:
        '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    },
    go: {
      file: "index.html",
      title: "<title>notes</title>",
      viewport:
        '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    },
    next: {
      file: "src/app/layout.tsx",
      title: 'title: "notes"',
      viewport:
        'viewport: Viewport = { width: "device-width", initialScale: 1 }',
    },
    start: {
      file: "src/routes/__root.tsx",
      title: '{ title: "notes" }',
      viewport:
        '{ name: "viewport", content: "width=device-width, initial-scale=1" }',
    },
  };

  it.each(readyStacks)(
    "titles the %s app's page with its slug, and sets a viewport",
    async (stack) => {
      const files = appFiles(await stackTemplate(stack), "notes");
      const { file, title, viewport } = pages[stack];

      expect(files.get(file)).toContain(title);
      expect(files.get(file)).toContain(viewport);
      for (const [path, text] of files) {
        expect(text, path).not.toMatch(/<title>example<|title: "example"/i);
      }
    },
  );
  it.each(readyStacks)(
    "gives the %s app an AGENTS.md about this app, not the example",
    async (stack) => {
      const agents = (await stackTemplate(stack)).get("AGENTS.md") ?? "";

      expect(agents).not.toMatch(/\bthe example\b/i);
      expect(agents).not.toMatch(/\ba `app\./);
    },
  );
});
