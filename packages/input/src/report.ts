// The only place robkit's packages write to the console: what a command
// prints, and what goes wrong that nobody calling can handle. Everything
// else takes a Print or a Report, so a test can see what it says.

/**
 * Where robkit says what went wrong when nobody calling it can handle it:
 * core's `logError`, the guard's default `onUnavailable` and the command
 * lines' fault printing. The message says what robkit was doing; the cause
 * is the error underneath, if there is one.
 */
export type Report = (message: string, cause?: unknown) => void;

/**
 * The default {@link Report}: the message on stderr, then the cause on its
 * own, with its stack and causes.
 */
export const reportToConsole: Report = (message, cause) => {
  console.error(message);
  if (cause !== undefined) console.error(cause);
};

/**
 * Where a command prints what it did and what to do next, a line or a
 * block of lines at a time. `runCommand` hands one to each command.
 */
export type Print = (line: string) => void;

/** The default {@link Print}: the line on stdout. */
export const printToConsole: Print = (line) => {
  console.log(line);
};
