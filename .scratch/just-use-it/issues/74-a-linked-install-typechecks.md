# 74: A linked install passes `pnpm typecheck`

**What to build:** On 2026-12-23 a thread reported that `pnpm typecheck` crashes in an install linked to the checkout, on `main` too, and that `vendor.test.ts` has a second failure. Both reproduce on `main` at 6f932448.

```sh
pnpm create-install ../try --stack start
cd ../try && pnpm typecheck
```

`@internal/admin-app` and `@internal/example-app` crash in `tsc` at `vite.config.ts`: `Debug Failure. False expression: parameter should have errors when reporting errors`. `install-checks.test.ts` fails the same way, so `pnpm check` fails.

A linked package takes what it runs on from the checkout, so a linked install has its own copy of each package the two share. TypeScript treats two copies as one package only when the name, the version and the versions of their peers all match. Two things broke that:

- **Vite and tsx.** Vite takes tsx as an optional peer. drizzle-kit 0.31.11 depends on `tsx: ^4.21.0`, so a new install resolved tsx 4.23.18 (out 2026-12-29; 4.23.16 came out 2026-12-12) and the checkout's lockfile holds 4.23.15. `tsc` then compared two Vites' `Plugin` types and crashed. TypeScript's version plays no part in the mismatch.
- **drizzle-orm and @opentelemetry/api.** shadcn 4.23.0 depends on `@modelcontextprotocol/server: ^2.3.1`. From 2.5.0 (2026-12-08) that depends on `@opentelemetry/api`, which drizzle-orm takes as an optional peer. The checkout installs no shadcn, so its drizzle-orm has none. The Vite crash hid this one.

The vendor test's failure is the test's. `robkit vendor` runs pnpm in the checkout, where Corepack picks the pnpm the manifest names. The test's checkout named none, so it ran the machine's default pnpm, and pnpm 10 can't pack a package with a `workspace:` dependency before it is installed: `ERR_PNPM_CANNOT_RESOLVE_WORKSPACE_PROTOCOL`.

**Blocked by:** none

**Status:** needs-triage

- [x] A linked install starts from the checkout's `pnpm-lock.yaml`, so pnpm resolves what the two share to the checkout's versions
- [x] A linked install's drizzle-orm goes without `@opentelemetry/api`, as the checkout's does
- [x] `pnpm typecheck` passes in a linked install on each of start, next, express and react-hono
- [x] The vendor test's checkout and install name their pnpm, as real ones do
- [x] The registry test finds core whatever peers pnpm names its folder after
- [ ] R has said whether a linked install should share one copy of each such package with the checkout instead

## Comments

- The `@opentelemetry/api` override is a pin. It waits on the checkout's lockfile holding `@opentelemetry/api` too, which it would if the checkout installed shadcn. `generate.ts` says so beside it.
- Both fixes keep two copies in step. Neither removes the second copy. Any package in an install and not in the checkout can bring another optional peer and break this again. The lasting fix is one copy of each shared package, and that changes how a linked install runs, so it is R's call.
- `@opentelemetry/api` also broke the registry test, which makes an install that isn't linked. Core runs on drizzle-orm, so pnpm now names core's folder `@robkit+core@0.0.0_@opentelemetry+api@1.9.1`, and the test looked for `@robkit+core@0.0.0`. Core was installed all along. It fails on `main` at 6f932448 too, where the typecheck crash stopped CI before it ran. The test now reads core's version through `apps/core`.
- Not checked: the React + Go stack's linked install.
