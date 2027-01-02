# 11: Make the Docker-free create-robkit checks reliable on Windows

**Status:** needs-triage

[GitHub issue #176](https://github.com/RobertScholey98/robkit/issues/176)

Five of create-robkit's tests fail on native Windows and pass in WSL. Fix the tests' setup, so a contributor on Windows can trust them. This doesn't add native Windows support for `pnpm dev`, which is [ticket 21 of just-use-it](../../just-use-it/issues/21-native-windows.md)'s question.

## Decision

From [the issue's comment](https://github.com/RobertScholey98/robkit/issues/176#issuecomment-8307907927), after a controlled comparison on `1b8591a1`:

- **Change tests, test helpers and this ticket only.** Product code, CI, dependencies and a contributor's own settings stay as they are.
- **Give the test's bare remote a path with forward slashes.** git found the pushed commit, but the Windows path's separators kept `pushedTo` from reading the repository's name. Its matching of real remotes doesn't change.
- **Give the test's empty home the settings folder turbo needs.** The tests still read none of the contributor's own git settings.
- **Run the vendor test's frozen install through `exec`.** Corepack gives Windows only a `pnpm.cmd`, which Node can't start without a shell.
- **Make the vendor test's checkout a pnpm workspace, as a real one is.** Without a `pnpm-workspace.yaml`, pnpm run from a package's folder missed the version the root names. A machine with pnpm 12 then ran that, and got exit code 1. See [the later comment](https://github.com/RobertScholey98/robkit/issues/176#issuecomment-8307959403).
- **Keep the exit codes the vendor tests expect, 3 and 4.** This corrects the test's checkout. It doesn't claim support for pnpm 12.

## Acceptance criteria

- [ ] Isolate the five reproducible failures on a clean base and establish whether they are caused by test setup or product behaviour. Cover the confirmed causes with focused tests before fixing them.
- [ ] Re-run the affected tests on native Windows, with the pinned pnpm from Corepack and no other `pnpm.exe`, and on WSL. Report failures and skips separately. Do not weaken assertions, lower thresholds, change global machine configuration or add blanket skips.
- [ ] Re-run the two vendor exit-code tests on their own with the machine's own PATH, where pnpm 12 comes first. The checkout in the test starts the pinned 11.28.9, and the tests get exactly 3 from the build and 4 from the pack.
- [ ] Check the cold fast gate on each and report whether the separate timeouts recur. Split off any unrelated confirmed defect rather than broadening this fix.

## Comments

Results on 2027-01-02, at `582d887b`:

- **The four test files.** Windows with the pinned pnpm: 55 passed and 3 skipped, as they were before. WSL: 58 passed.
- **The two vendor exit-code tests, with the machine's PATH.** Both passed on Windows, with 3 and 4, and the test's checkout ran pnpm 11.28.9. Before, it ran 12.15.0 and both got 1.
- **`pnpm check --force` in WSL.** It passed, all 79 tasks uncached.
- **`pnpm check --force` on Windows.** It failed, as it does on `1b8591a1`, with 75 of 79 tasks done on each. The tests this ticket fixes passed in it. [#178](https://github.com/RobertScholey98/robkit/issues/178) has the create-robkit commands that ran out of time on both. [#179](https://github.com/RobertScholey98/robkit/issues/179) has the repo-checks and site tasks that didn't finish.
