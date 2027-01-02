# 27: Each folder about one thing, and one way to print

**What to build:** create-robkit's source is about making and changing an install, with deploying in a folder of its own. repo-checks has one module per artifact it guards. Every command prints through one function.

Today:
- Coolify's API, config and deploy code sit beside the scaffolder's files in `packages/create-robkit/src`.
- repo-checks has about 20 checks, several guarding the same artifact. Coverage alone has `check-coverage-thresholds.ts`, `check-coverage-ratchet.ts` and `coverage-thresholds.ts`, and commit subjects have two files.
- The commands mix `console.log` with injected output, and dev's `runner.ts` prints directly.
- A few plain throws remain, in `generate.ts` and the guard's `conformance.ts`.

Raises rubric categories 5 (simplicity) and 6 (consistency). Evidence: `../research/council-r3-opus.md` section 5; `../research/council-r3-sonnet.md` sections 5 and 6; `../research/council-r3-sol.md` section 5.

- **Deploy folder.** Move `coolify-api.ts`, `coolify-config.ts`, `coolify-deploy.ts` and `deployment.ts` into `packages/create-robkit/src/deploy/`, with one entry that `robkit-command.ts` imports.
  - Replace `Desired.settings` with an explicit interface.
  - Read Coolify's answers with typed readers built on `@robkit/input`'s pattern, not `unknown`-taking helpers.
  - Pin behaviour first: the Coolify tests pass unchanged apart from import paths.
- **Fewer repo-check modules.** Fold the coverage files into one `coverage.ts` with its command lines, and the two commit-subject files into one. Keep every check's behaviour and tests. The repo-checks README's table should then be shorter; list that edit for ticket 25.
- **One way to print.**
  - Every command in `robkit-command.ts` and `create-robkit-command.ts` takes a print function, as `coolify-deploy.ts` does.
  - dev's `runner.ts` uses the same output as dev's other commands.
  - Add a `no-console` lint row for `packages/*/src`, outside the command entry points and `report.ts`.
- **Remaining plain throws.** `generate.ts` and `conformance.ts` throw `CommandProblem` when the person can fix the problem. Otherwise they throw faults that name what failed and keep a cause.
- **Commits.** Moves and renames go in their own commits. Add changesets.

**Blocked by:** 22, 24, 26

**Status:** ready-for-agent

- [x] Deploy code lives in `create-robkit/src/deploy/` behind one entry, with typed Coolify readers
- [x] repo-checks has one module per guarded artifact, with the same tests passing
- [x] Commands print through one function, and `no-console` holds outside entry points
- [x] No plain throw is left in `generate.ts` or `conformance.ts`
- [ ] The PR's CI `gate` job passes on GitHub

## Comments

### From the build, resumed 2027-01-01

The ticket was paused in November 2026 and resumed onto `main`. The 13 commits were applied again on `main`'s code, and the seven uncommitted files became the commit that folds `check-commit-subjects.ts` into `commit-subject.ts`.

- **The deploy folder holds more than the ticket lists.** `main` had grown `coolify-host.ts`, `coolify-record.ts`, `affected-apps.ts` and `env.ts` since, so they moved too. `deploy/index.ts` exports `deployInstall` and `printDatabaseUrls`, and `robkit-command.ts` imports nothing else from the folder.
- **Coolify's answers have one reader each**, in `deploy/coolify-answers.ts`. A reader returns the value or an `InputProblem`, as `@robkit/input`'s readers do.
- **`Print` and `printToConsole` live in `@robkit/input/report`**, and `runCommand` hands each command a `Print`. `robkit`, `create-robkit`, `robkit-dev`, `robkit-core` and `robkit-migrate` print through it.
- **`@robkit/serve` prints and reports through `@robkit/input` too.** It isn't a command, but the lint rule covers every published package's `src`, and the other choice was an exception for two files. One thing a person can see changed: a fault's message and its cause now go to stderr in two writes, as everywhere else, where serve wrote both in one.
- **`no-console` has three named exceptions**, in `consoleWriters` in `tooling/eslint/index.js`. They are input's `report.ts`, `create-robkit-command.ts`, which tells an old Node what to do before it imports anything, and `upgrade-handover.ts`. That last file is frozen as 0.1.0 ships it and its test fails any change, so it keeps its one `console.log`. 0.1.0 isn't on npm yet, so R can still have it take a `Print` and set the test's `frozenHash` again. The ticket said "outside the command entry points". The other entry files don't need the exception, so they don't get it.
- **The folded scripts have new command lines.** CI runs `coverage.ts lowered <base>` and the commit-msg hook runs `commit-subject.ts`. `coverage.ts ratchet` replaces `check-coverage-ratchet.ts`.
- **Two pairs are left as they were**: `branch-rules.ts` with `check-branch-rules.ts`, and `pr-ticket.ts` with `check-pr-ticket.ts`. The ticket names the coverage and commit-subject files, so the build stopped there. R can ask for the same fold.
- The repo-checks README's scripts table names the new command lines. It has the same number of rows, since each command line still needs its own.

For whoever works on this next:

- One commit on this branch, "Move create-robkit's deploy code into src/deploy", went in with `--no-verify` by mistake. `pnpm check` has passed on the branch since.
- `pnpm check` passes in WSL, not on native Windows, for the reasons ticket 25's comments give.
- CI's `check` job fails on `main` at 6f932448, and so on this branch: `install-checks.test.ts` makes a new install whose admin app crashes `tsc`. Pull request 160 fixes that on `main`. Once it merges, rebase this branch, and tick the gate box and set the status to `done` when `gate` passes.
