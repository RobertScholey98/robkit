// Taking an install to production: `robkit database-urls` and `robkit
// deploy`. robkit-command.ts reads their flags and calls these; the rest of
// the folder is theirs alone.
import { exec } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { CommandProblem } from "@robkit/dev/cli";
import {
  type Env,
  type InputProblem,
  isProblem,
  parseJson,
  type Slug,
} from "@robkit/input";
import type { Print } from "@robkit/input/report";
import { readCoolifyConfig } from "./coolify-config.ts";
import { deploy } from "./coolify-deploy.ts";
import { databaseUrls, deploymentOf } from "./deployment.ts";
import {
  readAffectedApps,
  readAppList,
  readCoolify,
  readDatabaseUrlsConfig,
} from "./env.ts";

export {
  deploymentOf,
  type AppDeployment,
  type DeploymentOptions,
  type DeploymentValue,
} from "./deployment.ts";

/**
 * `robkit database-urls`: prints each app's `DATABASE_URL` as a `KEY=value`
 * line, for the owner to set once on the host.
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
  /** Deploy every app, changed or not. */
  all: boolean;
  /** The apps to deploy, comma-separated, in place of the changed ones. */
  apps: string | undefined;
  /** Print each app's variables and contact nothing. */
  dryRun: boolean;
}

/**
 * `robkit deploy`: brings the install's applications on Coolify in line
 * with it, then deploys core and the apps that changed.
 *
 * @returns 1 if a step failed
 */
export async function deployInstall(
  root: string,
  { all, apps, dryRun }: DeployFlags,
  env: Env,
  print: Print,
): Promise<number | undefined> {
  const coolify = dryRun ? undefined : readCoolify(env);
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
    return;
  }
  const affected = all
    ? "all"
    : apps === undefined
      ? await affectedApps(root)
      : readAppList(apps);
  if (isProblem(affected)) throw new CommandProblem(affected.error);
  const ok = await deploy({
    coolify,
    config,
    deployments,
    affected,
    log: print,
  });
  return ok ? 0 : 1;
}

/** The apps turbo finds changed since TURBO_SCM_BASE, by slug. */
async function affectedApps(root: string): Promise<Slug[] | InputProblem> {
  const { stdout } = await promisify(exec)(
    "turbo ls --affected --output json",
    { cwd: root },
  );
  const parsed = parseJson(stdout, "turbo ls --affected's output");
  return isProblem(parsed) ? parsed : readAffectedApps(parsed.json);
}
