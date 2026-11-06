import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { install } from "@robkit/input/addresses";
import { isProblem } from "@robkit/input";
import type { Print } from "@robkit/input/report";
import { catalogOf, discoverApps, routesFor, type App } from "./apps.ts";
import { readDevConfig } from "./env.ts";
import { exec, prefixLines, startProblem } from "./exec.ts";
import { failuresOf, throwFailures } from "./failures.ts";
import { createProxy } from "./proxy.ts";
import { stopGroup } from "./process-group.ts";
import { provisionApps } from "./provision.ts";
import { CommandProblem } from "./run-command.ts";

/**
 * `robkit-dev`: runs the install in `root` for local development. Finds the
 * apps, refusing any folder that isn't a slug before it starts anything. Starts
 * Postgres, runs the provision step, starts every app and puts the proxy in
 * front. Stops it all on SIGINT or SIGTERM, or as soon as any app exits.
 * Says where each app answers, and why it stopped, through `print`.
 *
 * @returns the exit code: 0 after a signal, 1 if an app exited
 * @throws a {@link CommandProblem} for a variable that won't do, before
 *   anything starts; otherwise what failed while starting or stopping, once
 *   everything stopped: one failure as it is, or several in an AggregateError
 */
export async function runDev(
  root: string,
  env: NodeJS.ProcessEnv,
  print: Print,
): Promise<number> {
  const config = readDevConfig(env);
  if (isProblem(config)) throw new CommandProblem(config.error);
  const { domain, devPort, adminUrl } = config;
  const addresses = install({ domain, port: devPort });
  const apps = await discoverApps(root, devPort + 1);
  const appEnv: NodeJS.ProcessEnv = {
    ...env,
    ROBKIT_DOMAIN: domain,
    ROBKIT_CORE_URL: addresses.origin("core"),
    ROBKIT_APPS: catalogOf(apps),
  };
  delete appEnv.ROBKIT_DATABASE_URL;
  delete appEnv.DATABASE_URL;

  // The first reason to stop wins; later signals or exits change nothing.
  let outcome: "interrupted" | "failed" | undefined;
  // What failed, thrown once everything has stopped.
  const failures: unknown[] = [];
  const { promise: stopRequested, resolve: wake } =
    Promise.withResolvers<undefined>();
  const stopController = new AbortController();
  const stop = (why: "interrupted" | "failed") => {
    outcome ??= why;
    stopController.abort();
    wake(undefined);
  };
  const stopping = () => outcome !== undefined;
  const onSignal = () => {
    stop("interrupted");
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  const running: { slug: string; child: ChildProcess }[] = [];
  const proxy = createProxy(routesFor(apps, domain));

  const start = (app: App, databaseUrl: string | undefined) => {
    const child = spawn("pnpm", ["run", "dev"], {
      cwd: app.dir,
      env: {
        ...appEnv,
        ROBKIT_APP: app.slug,
        PORT: String(app.port),
        ...(databaseUrl && { DATABASE_URL: databaseUrl }),
      },
      // Its own process group, so stopping it reaches every process it spawns.
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    prefixLines(app.slug, child.stdout, process.stdout);
    prefixLines(app.slug, child.stderr, process.stderr);
    child.on("exit", (code, signal) => {
      if (stopping()) return;
      print(`${app.slug} exited (${String(signal ?? code)}), stopping`);
      stop("failed");
    });
    // Emitted instead of exit when the app can't start, such as pnpm
    // missing or its folder gone.
    child.on("error", (error) => {
      if (!stopping()) print(`${app.slug} couldn't start, stopping`);
      failures.push(startProblem("pnpm", ["run", "dev"], app.dir, error));
      stop("failed");
    });
    running.push({ slug: app.slug, child });
  };

  try {
    await exec("docker", ["compose", "up", "-d", "--wait"], { cwd: root, env });

    const databaseUrls = await provisionApps(root, {
      adminUrl,
      env: appEnv,
      signal: stopController.signal,
    });

    if (!stopping()) {
      for (const app of apps) start(app, databaseUrls.get(app.slug));
      proxy.listen(devPort);
      await once(proxy, "listening");
      const origins = apps.map((app) => `  ${addresses.origin(app.slug)}`);
      print(["", "robkit is running:", ...origins, ""].join("\n"));
    }
  } catch (error) {
    failures.push(error);
    stop("failed");
  }

  await stopRequested;
  const stopApps = running.map(
    ({ slug, child }) =>
      () =>
        stopGroup(slug, child.pid),
  );
  const closeProxy = () => {
    proxy.closeAllConnections();
    proxy.close();
  };
  const stopPostgres = () =>
    exec("docker", ["compose", "stop"], { cwd: root, env });
  // The apps stop together, then the proxy, then Postgres. Each stage runs
  // even when one before it failed, so nothing is left running.
  for (const stage of [stopApps, [closeProxy], [stopPostgres]]) {
    failures.push(...(await failuresOf(stage)));
  }
  process.off("SIGINT", onSignal);
  process.off("SIGTERM", onSignal);
  throwFailures(failures);
  return outcome === "failed" ? 1 : 0;
}
