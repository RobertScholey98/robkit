import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isProblem, isRecord, parseJson } from "@robkit/input";
import { CommandProblem } from "@robkit/input/command";
import { windowsCommandLine } from "./exec.ts";
import { isMissing } from "./files.ts";

/** How long `pnpm --version` may take. */
const probeTimeoutMs = 15_000;

const again = "then run pnpm dev again.";

/** The oldest Node and pnpm majors an install says it runs on. */
interface Oldest {
  /** From `engines.node`, such as `>=24`, if it names one. */
  node: number | undefined;
  /** From `packageManager`, such as `pnpm@11.28.9`, if it names one. */
  pnpm: number | undefined;
}

/** The first whole number `pattern` captures in `value`, if it is text with one. */
function majorIn(value: unknown, pattern: RegExp): number | undefined {
  const major =
    typeof value === "string" ? pattern.exec(value)?.[1] : undefined;
  return major === undefined ? undefined : Number(major);
}

/**
 * The oldest Node and pnpm the install in `root` names in its
 * `package.json`. One it doesn't name isn't checked.
 *
 * @throws a {@link CommandProblem} when the file isn't JSON
 */
async function oldestIn(root: string): Promise<Oldest> {
  let text: string;
  try {
    text = await readFile(join(root, "package.json"), "utf8");
  } catch (error) {
    if (isMissing(error)) return { node: undefined, pnpm: undefined };
    throw error;
  }
  const parsed = parseJson(text, join(root, "package.json"));
  if (isProblem(parsed)) throw new CommandProblem(parsed.error);
  const manifest = isRecord(parsed.json) ? parsed.json : {};
  const engines = isRecord(manifest.engines) ? manifest.engines : {};
  return {
    node: majorIn(engines.node, /(\d+)/),
    pnpm: majorIn(manifest.packageManager, /^pnpm@(\d+)\./),
  };
}

type Probe =
  | { outcome: "answered"; output: string }
  | { outcome: "failed"; output: string };

/**
 * Runs `command` in `cwd` and reads what it prints. It fails if it can't
 * start, exits non-zero or takes longer than {@link probeTimeoutMs}. On
 * Windows the shell starts it, as `exec` does.
 */
async function probe(
  command: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<Probe> {
  const windows = process.platform === "win32";
  const child = spawn(
    windows ? windowsCommandLine(command, args) : command,
    windows ? [] : args,
    {
      cwd,
      env,
      shell: windows,
      stdio: ["ignore", "pipe", "pipe"],
      timeout: probeTimeoutMs,
    },
  );
  let output = "";
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    output += chunk;
  });
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
    output += chunk;
  });
  try {
    const closed: unknown[] = await once(child, "close");
    const [code] = closed;
    output = output.trim();
    return code === 0
      ? { outcome: "answered", output }
      : { outcome: "failed", output };
  } catch (error) {
    // The command couldn't start, which the caller reports as missing.
    return { outcome: "failed", output: String(error) };
  }
}

/** What is wrong with the running Node, if anything. */
function nodeProblem(
  version: string,
  oldest: number,
): CommandProblem | undefined {
  if ((majorIn(version, /^v?(\d+)\./) ?? Number.NaN) >= oldest) {
    return undefined;
  }
  const node = String(oldest);
  return new CommandProblem(
    `This install needs Node ${node} or later, as its package.json says, and this is Node ${version}. Install Node ${node}, such as with nvm install ${node}, ${again}`,
  );
}

/** What is wrong with pnpm, if anything. */
function pnpmProblem(
  answer: Probe,
  oldest: number,
): CommandProblem | undefined {
  const pnpm = String(oldest);
  if (answer.outcome === "failed") {
    return new CommandProblem(
      `pnpm --version didn't run. Install pnpm ${pnpm} or later, with corepack enable or npm install -g pnpm, ${again}`,
    );
  }
  if ((majorIn(answer.output, /^v?(\d+)\./) ?? Number.NaN) >= oldest) {
    return undefined;
  }
  return new CommandProblem(
    `This install needs pnpm ${pnpm} or later, as its package.json says, and pnpm --version says ${answer.output}. Run corepack enable or npm install -g pnpm, ${again}`,
  );
}

/**
 * Checks, before `robkit-dev` starts anything, that Node and pnpm are at
 * least the versions the install in `root` names: `engines.node` and
 * `packageManager` in its `package.json`. Runs pnpm in `root` with `env`,
 * so it answers as the install's own scripts would. Docker is
 * `checkBeforeStart`'s to check.
 *
 * @param nodeVersion the running Node's version, which tests replace
 * @throws a {@link CommandProblem} saying what to install, or an
 *   AggregateError of both when neither will do
 */
export async function checkPrerequisites(
  root: string,
  env: NodeJS.ProcessEnv,
  nodeVersion: string = process.versions.node,
): Promise<void> {
  const oldest = await oldestIn(root);
  const problems: CommandProblem[] = [];
  if (oldest.node !== undefined) {
    const node = nodeProblem(nodeVersion, oldest.node);
    if (node) problems.push(node);
  }
  if (oldest.pnpm !== undefined) {
    const pnpm = pnpmProblem(
      await probe("pnpm", ["--version"], root, env),
      oldest.pnpm,
    );
    if (pnpm) problems.push(pnpm);
  }
  const [only, ...more] = problems;
  if (only && more.length === 0) throw only;
  if (only) {
    throw new AggregateError(
      problems,
      "Node and pnpm are both older than this install needs.",
    );
  }
}
