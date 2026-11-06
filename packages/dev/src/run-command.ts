import {
  printToConsole,
  reportToConsole,
  type Print,
  type Report,
} from "@robkit/input/report";

/**
 * A problem the person running a command can fix, such as a flag it lacks or
 * a folder that isn't an install. Its message says what to do, so the
 * command line prints only that.
 */
export class CommandProblem extends Error {
  override name = "CommandProblem";
}

/** Where a fault robkit didn't expect gets reported. */
export const reportFaultsAt =
  "https://github.com/RobertScholey98/robkit/issues";

/**
 * The one top-level handler of each of robkit's command lines. Runs `main`
 * with `print`, the one way the command prints, and returns its exit code. A
 * {@link CommandProblem} reports its message alone and exits 1. Anything
 * else is a fault in robkit: it reports that it's a bug and where to report
 * it, with the fault as the cause, so its stack and causes print whole, and
 * exits 1.
 *
 * @param report where problems and faults go, `reportToConsole` by default
 * @param print where the command's own lines go, `printToConsole` by default
 */
export async function runCommand(
  main: (print: Print) => Promise<number | undefined>,
  report: Report = reportToConsole,
  print: Print = printToConsole,
): Promise<number> {
  try {
    return (await main(print)) ?? 0;
  } catch (error) {
    if (error instanceof CommandProblem) {
      report(error.message);
    } else {
      report(
        `robkit hit a bug. Report it at ${reportFaultsAt}, with the error below.`,
        error,
      );
    }
    return 1;
  }
}
