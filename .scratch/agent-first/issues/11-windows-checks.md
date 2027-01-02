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
- [ ] Check the cold fast gate on each and report whether the separate timeouts recur. Split off any unrelated confirmed defect rather than broadening this fix.
