// Taking an install to production: `robkit database-urls` and `robkit
// deploy`. robkit-command.ts reads their flags and calls these; the rest of
// the folder is theirs alone.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { CommandProblem } from "@robkit/dev/cli";
import { type Env, isProblem, parseJson } from "@robkit/input";
import type { Print } from "@robkit/input/report";
import { gitHistory, pushedTo } from "./affected-apps.ts";
import { readCoolifyConfig } from "./coolify-config.ts";
import { deploy } from "./coolify-deploy.ts";
import { databaseUrls, deploymentOf } from "./deployment.ts";
import { readAppList, readCoolify, readDatabaseUrlsConfig } from "./env.ts";

export {
  deploymentOf,
  type AppDeployment,
  type DeploymentOptions,
  type DeploymentValue,
} from "./deployment.ts";

/**
 * `robkit database-urls`: prints each app's `DATABASE_URL` as a `KEY=value`
 * line, for the owner to set once on the host.
 *
 * @throws a {@link CommandProblem} for a variable in `env` that won't do
 */
export async function printDatabaseUrls(
  root: string,
  env: Env,
  print: Print,
): Promise<void> {
  const config = readDatabaseUrlsConfig(env);
  if (isProblem(config)) throw new CommandProblem(config.error);
  for (const [name, url] of await databaseUrls(root, config)) {
    print(`${name}=${url}`);
  }
}

/** `robkit deploy`'s flags. */
export interface DeployFlags {
  /** Consider every app, changed or not. */
  all: boolean;
  /** The apps to consider, comma-separated, in place of the changed ones. */
  apps: string | undefined;
  /** Read Coolify and print the plan, writing nothing to it. */
  dryRun: boolean;
}

/**
 * `robkit deploy`: brings the install's applications on Coolify in line
 * with the install in `root`, then deploys core and the apps that changed.
 * Without `COOLIFY_URL` it deploys nothing, and a dry run prints each
 * app's variables instead.
 *
 * @returns 1 if a step failed
 * @throws a {@link CommandProblem} for a variable or `coolify.json` that
 *   won't do, or a checkout whose commit isn't pushed where Coolify builds
 */
export async function deployInstall(
  root: string,
  { all, apps, dryRun }: DeployFlags,
  env: Env,
  print: Print,
): Promise<number | undefined> {
  const coolify = readCoolify(env);
  if (isProblem(coolify)) throw new CommandProblem(coolify.error);
  // An install's CI deploys from its first push, before Coolify is set up.
  if (!coolify && !dryRun) {
    print("COOLIFY_URL is not set, so nothing was deployed.");
    return;
  }
  const configPath = join(root, "coolify.json");
  if (!existsSync(configPath)) {
    throw new CommandProblem(
      "This install has no coolify.json. See docs/deploy.md to set one up.",
    );
  }
  const parsed = parseJson(await readFile(configPath, "utf8"), "coolify.json");
  const config = isProblem(parsed) ? parsed : readCoolifyConfig(parsed.json);
  if (isProblem(config)) throw new CommandProblem(config.error);
  const deployments = await deploymentOf(root, {
    domain: config.domain,
    trustedProxy: config.trustedProxy,
  });

  if (!coolify) {
    for (const { slug, env: variables } of deployments) {
      print(`${slug}:`);
      for (const [key, value] of Object.entries(variables)) {
        const shown =
          "literal" in value ? value.literal : `(shared) ${value.shared}`;
        print(`  ${key}=${shown}`);
      }
    }
    print(
      "Set COOLIFY_URL and COOLIFY_TOKEN to see which apps would deploy and why: the reasons need the host.",
    );
    return;
  }
  const choice = all
    ? "all"
    : apps === undefined
      ? "changed"
      : readAppList(apps);
  if (isProblem(choice)) throw new CommandProblem(choice.error);
  const history = await gitHistory(root);
  if (!(await pushedTo(root, config))) {
    const { branch, repository } = config;
    throw new CommandProblem(
      `Coolify builds ${branch} as ${repository} holds it, not this checkout, so robkit deploy runs only from a commit pushed there. This checkout's commit, ${history.head.slice(0, 7)}, isn't on ${branch} at a remote for ${repository}. Push it, or fetch if it's pushed already, then deploy again. A remote counts when its URL ends in ${repository}.`,
    );
  }
  const ok = await deploy({
    coolify,
    config,
    deployments,
    apps: choice,
    history,
    dryRun,
    log: print,
  });
  return ok ? 0 : 1;
}
