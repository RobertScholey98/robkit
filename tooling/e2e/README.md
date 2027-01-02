# @internal/e2e

The whole-stack test, the registry test and the production test. Each makes real installs from create-robkit's templates and takes a browser through them in Chromium. It is private and never published.

Every test here needs Docker and Linux. [docs/testing.md](../../docs/testing.md) says what each suite does, what it prints when it fails, and how to clean up after a crash.

## Run it

```sh
pnpm --filter @internal/e2e exec playwright install --with-deps chromium   # once
pnpm --filter @internal/e2e test                                           # the whole-stack and registry tests
pnpm --filter @internal/e2e exec vitest run src/start.test.ts -t "signs guests in with codes"   # one journey
pnpm --filter @internal/e2e test:production                                # the production test, about nine minutes
```

Each journey waits for the stack and claims the install if nothing has, so `-t` runs any one alone.

## The whole-stack test

`src/install.ts` is the global setup of the `stacks` Vitest project. Before any suite starts, it makes an install linked to this checkout for each stack create-robkit can make, with its example app on that stack, and in each adds an app on the next stack with `robkit add`. It also makes a second install of each for `install-checks.test.ts`, whose builds and edits would otherwise land under a running `pnpm dev`.

Each stack's suite runs `pnpm dev` in its install and takes the owner and guests through it.

| File                                                                                                        | What it does                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `start.test.ts`, `react-hono.test.ts`, `react-spa.test.ts`, `express.test.ts`, `next.test.ts`, `go.test.ts` | One stack's journeys each: `describeJourneys("<stack>")`, with any journey only that stack's example has                                     |
| `install-journeys.ts`                                                                                       | `describeJourneys(name)`: the stack's own tests (the hub, core, claiming the install, Ctrl-C) and every journey, in order                    |
| `dev-stack.ts`                                                                                              | Starting and stopping `pnpm dev` for a suite: `up()` waits until every app answers, `claimed()` also claims the install                      |
| `owner-journey.ts`                                                                                          | The example app's guard sends the owner to sign in, back to the app, and through core's refresh                                              |
| `guest-journey.ts`                                                                                          | A guest signs in with an access code and opens what their roles allow                                                                        |
| `role-journey.ts`                                                                                           | Changing a role's apps in admin reaches the app's guard. Waits out the cached rule, so it is slow                                            |
| `added-app-journey.ts`                                                                                      | The app `robkit add` made answers on its own subdomain                                                                                       |
| `cross-origin-journey.ts`                                                                                   | An app refuses its own POST sent from a sibling app's page                                                                                   |
| `framing-journey.ts`                                                                                        | Admin and the example refuse to draw in a frame on a sibling app's page                                                                      |
| `server-function-journey.ts`, `lapsed-call-journeys.ts`                                                     | A call from the page with a lapsed session goes through core's refresh: Start's server function, the APIs of Go and React SPA, Next's action |
| `theme-journey.ts`                                                                                          | The hub's controls follow the theme's variables                                                                                              |
| `a11y-journey.ts`                                                                                           | axe checks every install's hub, admin and apps                                                                                               |
| `bounces.ts`, `browser.ts`, `next-images.ts`                                                                | Matchers for the pages a guard sends a browser through, what each browser saw, and an image for Next's optimizer                             |
| `install-checks.test.ts`                                                                                    | Every install passes its own CI workflow; on Start, its lint catches a cross-app import and its pre-commit hook refuses one                  |
| `own-ci.ts`, `clean-path.ts`                                                                                | Reading the install's CI workflow, and a `PATH` that can't see robkit's own bins                                                             |
| `core-app.test.ts`                                                                                          | The install's `apps/core` migrates core's schema as its own step, and keeps its signing key                                                  |
| `config-problems.test.ts`                                                                                   | An app with a config problem prints that problem alone and exits 1                                                                           |
| `go-migrate.test.ts`                                                                                        | The Go example's migrator, when two runs race or Postgres refuses it                                                                         |

Each journey's test sits in its `*-journey.ts` file, beside its browser steps.

## The registry test

The `registry` Vitest project makes its installs the way a new owner does, with `npm create robkit` from a local npm registry that holds robkit's packed packages.

| File                       | What it does                                                                      |
| -------------------------- | --------------------------------------------------------------------------------- |
| `registry.test.ts`         | `npm create robkit` alone installs and commits an install, at the versions packed |
| `upgrade.test.ts`          | `robkit upgrade` moves that install to a newer robkit, which then installs        |
| `vendored-upgrade.test.ts` | `robkit upgrade` in an install that runs the tarballs `robkit vendor` packed      |
| `registry.ts`              | The local registry                                                                |
| `newer-version.ts`         | A second version of robkit's packages, for the upgrade tests                      |

## The production test

`production.test.ts` runs with its own config, `vitest.production.config.ts`. It vendors the default install, builds each app's image from the install's Dockerfile, and runs the journey over https behind Caddy on `robkit.test`.

| File                     | What it does                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------- |
| `production.test.ts`     | The journey: claim, a guest signs in, the sign-in limit, and an app added on every other stack |
| `production-stack.ts`    | The host: its network, Postgres and Caddy                                                      |
| `production-apps.ts`     | Building and starting each app's image                                                         |
| `production-checks.ts`   | What the test asks of the stack                                                                |
| `production-journey.ts`  | The browser steps                                                                              |
| `extraneous-packages.js` | Runs inside each image and fails on a package the app doesn't reach                            |

CI runs it on every push to `main`, nightly, and on a pull request labelled `production`.

## Screenshots

`pnpm --filter @internal/e2e screenshots` runs `src/screenshots.ts`, which takes the screenshots robkit.dev shows from an install it makes.
