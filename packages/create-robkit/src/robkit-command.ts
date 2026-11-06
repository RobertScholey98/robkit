#!/usr/bin/env node
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CommandProblem, runCommand } from "@robkit/dev/cli";
import type { Print } from "@robkit/input/report";
import {
  defaultDevPort,
  defaultDomain,
  install as addresses,
} from "@robkit/input/addresses";
import { addApp, readInstallChoices } from "./add.ts";
import { readArgs } from "./args.ts";
import {
  addCommandFor,
  addUsage,
  appChoicesFromFlags,
  askAdd,
} from "./add-wizard.ts";
import { deployInstall, printDatabaseUrls } from "./deploy/index.ts";
import { installDependencies } from "./set-up.ts";
import { vendorDir, vendorPackages } from "./vendor.ts";

/** Where an install's apps answer under pnpm dev. */
const dev = addresses({ domain: defaultDomain, port: defaultDevPort });

const usage = `${addUsage}

Usage: robkit check

Checks that every app in the install keeps to the layer rule, and names
each place one breaks it.

Usage: robkit vendor

In an install made with --link, packs the robkit packages it links to into
${vendorDir} and points the install at them, so it builds without the
checkout.

Usage: robkit database-urls

Prints the DATABASE_URL of each app with a database, as KEY=value lines to
set once as shared variables on the host. Reads the host's Postgres admin
URL from ROBKIT_ADMIN_DATABASE_URL and the install's database secret from
ROBKIT_DB_SECRET.

Usage: robkit deploy [--all | --apps <list>] [--dry-run]

Brings the install's applications on Coolify in line with the install, as
coolify.json describes it, then deploys core and the apps that changed
since TURBO_SCM_BASE. Reads COOLIFY_URL and COOLIFY_TOKEN. With --dry-run,
prints each app's variables and contacts nothing.`;

process.exitCode = await runCommand(async (print) => {
  const [command] = process.argv.slice(2);
  const commands: Record<
    string,
    (print: Print) => Promise<number | undefined>
  > = {
    check,
    vendor,
    "database-urls": databaseUrls,
    deploy,
  };
  return (commands[command ?? ""] ?? add)(print);
});

async function check(print: Print): Promise<number> {
  const { positionals } = readArgs({ allowPositionals: true }, usage);
  if (positionals.length > 1) throw new CommandProblem(usage);
  const root = process.cwd();
  // Refuses a folder that isn't an install.
  await readInstallChoices(root);
  // check.ts loads TypeScript, a third of a second, so only check loads it.
  const { checkInstall, describeViolation } = await import("./check.ts");
  const violations = await checkInstall(root);
  for (const violation of violations) print(describeViolation(violation));
  return violations.length > 0 ? 1 : 0;
}

async function vendor(print: Print): Promise<undefined> {
  const { positionals } = readArgs({ allowPositionals: true }, usage);
  if (positionals.length > 1) throw new CommandProblem(usage);
  const root = process.cwd();
  // Refuses a folder that isn't an install.
  await readInstallChoices(root);
  await vendorPackages(root);
  if (existsSync(join(root, "node_modules"))) {
    await installDependencies(root);
  }
  print(
    `Packed robkit's packages into ${vendorDir}. Commit it with the install.`,
  );
}

async function databaseUrls(print: Print): Promise<undefined> {
  const { positionals } = readArgs({ allowPositionals: true }, usage);
  if (positionals.length > 1) throw new CommandProblem(usage);
  const root = process.cwd();
  // Refuses a folder that isn't an install.
  await readInstallChoices(root);
  await printDatabaseUrls(root, process.env, print);
}

async function deploy(print: Print): Promise<number | undefined> {
  const { values, positionals } = readArgs(
    {
      allowPositionals: true,
      options: {
        all: { type: "boolean", default: false },
        apps: { type: "string" },
        "dry-run": { type: "boolean", default: false },
      },
    },
    usage,
  );
  if (positionals.length > 1) throw new CommandProblem(usage);
  const root = process.cwd();
  // Refuses a folder that isn't an install.
  await readInstallChoices(root);
  return deployInstall(
    root,
    { all: values.all, apps: values.apps, dryRun: values["dry-run"] },
    process.env,
    print,
  );
}

async function add(print: Print): Promise<undefined> {
  const { values, positionals } = readArgs(
    {
      allowPositionals: true,
      options: {
        stack: { type: "string" },
        access: { type: "string" },
        roles: { type: "string" },
        icon: { type: "string" },
      },
    },
    usage,
  );
  const [command, given, ...rest] = positionals;
  if (command !== "add" || rest.length > 0) throw new CommandProblem(usage);
  const root = process.cwd();
  // Refuses a folder that isn't an install.
  await readInstallChoices(root);
  const asked = Object.keys(values).length === 0;
  const choices = asked
    ? await askAdd(root, given)
    : appChoicesFromFlags(given ?? fail(addUsage), values);
  await addApp(root, choices);
  // An install whose dependencies are in keeps them in, new app included.
  const hasDependencies = existsSync(join(root, "node_modules"));
  if (hasDependencies) {
    await installDependencies(root);
  }
  print(`Added apps/${choices.slug}. Next:
${hasDependencies ? "" : "\n  pnpm install"}
  pnpm dev

Then open ${dev.origin(choices.slug)}.`);
  if (asked) {
    print(`
The same app without the questions:

  pnpm ${addCommandFor(choices)}`);
  }
}

function fail(message: string): never {
  throw new CommandProblem(message);
}
