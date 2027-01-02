# create-robkit

`npm create robkit` and the `robkit` command. Init writes an install: core, the hub, admin, one Postgres and an example app. Inside an install, `robkit` adds apps, checks the layer rule, and deploys to Coolify.

People making an install run init once. Every install takes `create-robkit` as a dev dependency and runs `robkit` through its `pnpm robkit` script. robkit's whole-stack test calls `init` directly.

## Example

```sh
npm create robkit my-install
cd my-install
pnpm dev
```

Init needs Node 24 or later, and pnpm when it installs, and checks both before it writes anything. It asks for the example app's stack, writes the install, installs its dependencies and makes its first commit, then prints the next commands and the hub's address. `--stack <name>` skips the question. `--no-install` writes the files only. Docker isn't needed until `pnpm dev`, so init only warns when it's missing.

The packages aren't on npm yet. Until they are, make an install from a checkout of this repo:

```sh
pnpm install
pnpm create-install                                  # asks for a folder and the example's stack
pnpm create-install ../my-install --stack start      # or asks nothing
```

`pnpm create-install` runs `src/create-robkit-command.ts --link`: it links the install's `@robkit/*` packages to this checkout, then installs and commits as init always does. A linked install starts from this checkout's `pnpm-lock.yaml`. It has its own copy of each package it shares with the linked packages, such as Vite and drizzle-orm, and TypeScript treats two copies as one package only when their peers are at the same versions too. pnpm keeps the lockfile's versions where they fit. robkit's registry test runs `npm create robkit` against a local registry.

`pnpm create robkit` works too, unless pnpm's `minimumReleaseAgeStrict` is on: then pnpm refuses a create-robkit released in the last day, and only the install it writes exempts robkit's packages. Use `npm create robkit` on a release day.

Inside an install:

```sh
pnpm robkit add                                       # asks for the name, stack, who may open it and an icon
pnpm robkit add notes --stack react-hono --access roles --roles Family --icon 📝
pnpm robkit migrate notes                             # applies a new migration in the running pnpm dev
pnpm robkit upgrade                                   # moves the install to the newest robkit, or to the version given
pnpm robkit check                                     # the install's layer rule; pnpm lint runs it
pnpm robkit vendor                                    # packs the linked packages, and what they run on, into vendor/robkit
pnpm robkit vendor --from ../robkit                   # packs them again from a checkout, in an install with no link left
```

`robkit database-urls` and `robkit deploy` are for production. The install's `docs/deploy.md` is the runbook for both.

From code, as the whole-stack test does (`tooling/e2e/src/install.ts`):

```ts
import { init } from "create-robkit";

const { notes } = await init({ exampleStack: "start" }, "/tmp/my-install", {
  link: true,
});
for (const note of notes) console.log(note);
```

## Exports

| Export                                                                       | What it is                                                                                                                                                                                                |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create-robkit` (bin)                                                        | Init. Flags: `--stack <name>`, `--no-install`, `--link`                                                                                                                                                   |
| `robkit` (bin)                                                               | `add`, `migrate`, `upgrade`, `check`, `vendor`, `database-urls` and `deploy`, run inside an install                                                                                                       |
| `init(choices, dir, options)`, `InitOptions`, `InitResult`                   | Checks what init needs, generates and writes an install, then unless `install` is false, installs it and makes its first commit. Returns notes to print                                                   |
| `Choices`, `defaultChoices`                                                  | What init asks: `{ exampleStack }`. The default is `start`                                                                                                                                                |
| `stacks`, `readyStacks`, `stackFrom`, `Stack`                                | The stacks: `start` (TanStack Start), `react-hono` (React with Hono), `react-spa` (a React single-page app with Hono), `express` (React with Express), `next` (Next.js) and `go` (React with a Go server) |
| `deploymentOf(...)`, `AppDeployment`, `DeploymentOptions`, `DeploymentValue` | Each app's Coolify variables, as `robkit deploy` sets them                                                                                                                                                |

## What it must never do

- Ask for more than the folder and the example's stack. Every install has the same tooling ([ADR 0009](../../docs/adr/0009-one-opinionated-stack.md)).
- Touch the network while it writes an install. The UI kit is committed shadcn output, which `pnpm --filter create-robkit shadcn-kit` regenerates. Only `pnpm install` fetches, once every file is written.
- Provision or start an app in `robkit add`. It writes files and installs, then asks a running `pnpm dev` to provision and start the app; with none running, the next `pnpm dev` does.
- Lint or typecheck the templates as robkit's own code. They are an install's files, and the whole-stack test checks them in a generated install.

## For contributors

### Init

- Every install gets the same tooling: pnpm, Drizzle, shadcn on Base UI, ESLint with Prettier, Husky with lint-staged, and Vitest.
- Init asks only for the folder and the example app's stack. Before the install starts, it prints the flags that make the same install: `--stack`, and `--no-install` and `--link` when it was given them.
- `src/create-robkit-command.ts` has no static import: it checks Node's version, then loads `src/init-command.ts` with `import()`. A static import would load first, and an older Node would print a syntax error instead of the message. `create-robkit-command.test.ts` reads the file for one.
- `init` in `src/init.ts` is the one operation from choices to a finished install: check, generate, write, then unless told not to install, start git, install dependencies and commit, in that order, so Husky's postinstall finds the repository. The command line and the whole-stack test both call it.
- Every check runs before init writes anything (`src/toolchain.ts`). Go for a Go example. pnpm when it installs: it asks `pnpm --version` in a folder whose `packageManager` names the install's version, since Corepack's pnpm and pnpm 10 or later switch to it there and pnpm 9 doesn't. Docker is a note, not a stop.
- The first commit (`firstCommit` in `src/set-up.ts`) skips the install's pre-commit hook. When git is missing, has no name or email, or fails, init returns a one-line note and carries on.
- A failed `pnpm install`, after init or `robkit add` wrote its files, names the folder and says to run `pnpm install` there (`finishInstall`). "Try again" would hit a folder that isn't empty.
- npm passes its registry to create-robkit as `npm_config_registry`, which pnpm doesn't read, so `installDependencies` hands it on as `pnpm_config_registry`.
- The generator reads `base` in memory, mounts the example's stack at `apps/example`, writes the catalog from robkit's own, covering every stack, and records the example's stack in `robkit.json`.
- `readRobkitRepo` in `src/robkit-repo.ts` is where the generator gets what an install takes from robkit: the catalog, pnpm's version, each package's version, the lint policy and the Go module. The build writes them to `dist/carried.json` with `scripts/carry.ts`, and the built package reads that, so it needs no checkout. The source, and any run with `--link`, reads the checkout. `turbo.json` names each file the build reads as an input to `create-robkit#build`, and `src/robkit-repo.test.ts` fails if one is missing.
- Every install of one robkit version has the same `packages/ui`, `packages/theme`, `packages/core-client` and catalog.

### Upgrade

`robkit upgrade` runs in two steps, because the robkit an install has can't know what a newer one needs.

1. The installed robkit checks everything, in `src/upgrade.ts`: git, a commit, a clean tree, no link at or above a path it writes, no `pnpm dev` running (`devRunning` from `@robkit/dev/cli`), and a newer version on the registry the install's pnpm uses (`pnpm view`). Then `handOver` in `src/upgrade-handover.ts` sets the catalog's create-robkit entry to the new version, runs `pnpm install`, and runs `pnpm exec robkit upgrade --finish <old version>`. It leaves every `@robkit/*` entry at the old version, so it names no package a later robkit might drop.
2. The robkit that install brought answers it with `finishUpgrade` in `src/upgrade.ts`. It checks for links again, since it can be run by hand. It replaces `tooling/eslint` and, in an install with a Go app, `vendor/robkit/go` with what it carries, adds or raises the catalog entries `installCatalog` gives, robkit's own packages among them, raises `packageManager`, and installs again if it changed either. Then it prints what changed and create-robkit's `CHANGELOG.md` between the two versions.

A failure in either step puts back the five paths upgrade writes, from the last commit (`putBack`). So does Ctrl+C, which stops the command the first step is running and not the first step. The tree was clean when it started, so what changed there is upgrade's own.

An install that runs the tarballs `robkit vendor` packed takes no handover. After the same checks, `leaveVendor` in `src/upgrade.ts` moves it to the registry's copy of the robkit running, and to no other version, since only that robkit knows which packages it has. It refuses when the catalog holds a newer robkit than the one running, as `pnpm dlx` can fetch an older one. It removes the overrides that name a tarball in `vendor/robkit` and no other, sets robkit's catalog entries to its versions, then does the second step's work and installs. It removes the tarballs last, because `putBack` doesn't restore them. When the registry lacks that version, a 404 for create-robkit included, it changes nothing and names `pnpm dlx --package create-robkit robkit upgrade`, which runs the registry's newest robkit in the install.

`src/upgrade-handover.ts` is frozen once 0.1.0 is on npm: 0.1.0's first step hands every later upgrade over with it. So the call, its one argument and the state it leaves are public, like an export, and every later `finishUpgrade` must answer them. `src/upgrade-handover.test.ts` runs that file, then the current second step, and holds the file to a hash. To change the first step in a later version, copy the file, change the copy, and import the copy from `src/upgrade.ts`. Keep the frozen file and its test. Put anything that can live in the second step there, since it can change in any version.

### The templates

- `src/choices.ts` lists the stacks: the ready ones, then the ones coming later, which the wizard shows but can't pick. A new stack is one entry there plus its folder, `templates/stacks/<name>`, and its adapter and tests: [Add a stack](#add-a-stack) lists them. Every install offers every ready stack.
- `templates/base` is the install itself: core, Compose, turbo, the hub and admin, `packages/core-client`, `packages/theme`, `packages/ui`, the ESLint, Prettier, lint-staged and Husky config, the Dockerfile, the CI workflow and the install's root `AGENTS.md`.
- `templates/stacks/<name>` is one app, with its Drizzle schema, migrations and `migrate` script, and its own `AGENTS.md`. Its page is titled `example`, as `<title>example</title>` or `title: "example"`, and `appFiles` in `src/generate.ts` swaps that for the new app's slug.
- The templates are an install's own files: the install lints and tests them, so robkit's ESLint and TypeScript skip them.
- The Dockerfile builds an app in a turbo-pruned workspace, then deletes every `node_modules` and installs only that app's production dependencies, and runs it on the Node image without npm, Yarn or Corepack. So an app's `dependencies` are what its server imports, and what Vite bundles is a dev dependency: the hub's and admin's React, theme and UI kit.
- The hub and admin call core only through `callCore` from the install's `packages/core-client`, whose `fakeCore` their tests answer from.

### Change a template

The hub, admin and core-client are template files, not packages of this repo. Init copies them into each install, so a change shows up only in installs made after it, or in a preview install brought up to date.

| What            | Where, under `templates/`                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------- |
| The hub         | `base/apps/hub/src/`: the launcher (`launcher.tsx`), sign-in forms and `core-api.ts`              |
| Admin           | `base/apps/admin/src/client/` for its screens, and `src/server.ts` for its server                 |
| core-client     | `base/packages/core-client/src/`: `call-core.ts`, and `fake-core.ts`, which the tests answer from |
| Core's app      | `base/apps/core/package.json`, whose scripts run `robkit-core` from `@robkit/core`                |
| The example app | `stacks/<stack>/`, mounted at `apps/example`                                                      |

An install's paths match the template's: `templates/base/apps/hub/src/launcher.tsx` becomes `apps/hub/src/launcher.tsx`. The one exception is `.gitignore`, which the template keeps as `gitignore` because npm would drop it from the package.

A generated install's `tooling/eslint` isn't a template. Init copies it from robkit's own `tooling/eslint`: `policy.js` and every rule file it imports. Change the policy there.

To change a template:

1. **Make a preview install**, once, from the root of your checkout:

   ```sh
   pnpm preview-install                     # in ../robkit-preview; or name a folder, and --stack next
   ```

   It is a linked install, like `pnpm create-install` makes, with its dependencies installed. A change under `packages/*/src` shows up in it at once.

2. **Change the template** under `packages/create-robkit/templates/`, then bring the preview up to date:

   ```sh
   pnpm preview-install
   ```

   It writes only the files whose template changed and prints each one, removes the files the templates dropped, and runs `pnpm install` only when a `package.json` or `pnpm-workspace.yaml` changed. Files the templates never had, such as the lockfile and `node_modules`, stay. Edit the template, not the preview: the next run overwrites the preview's copy of any file the templates have.

3. **Check it in the preview**, with no Docker:

   ```sh
   cd ../robkit-preview
   pnpm turbo run test --filter=@internal/hub-app --filter=@internal/admin-app --filter=@internal/core-client
   pnpm lint
   pnpm typecheck
   ```

   These take seconds. A change to admin's or the hub's screens has component tests beside it, `Admin.test.tsx` and `launcher.test.tsx`, which the first command runs.

   `pnpm dev` in the preview shows the change in a browser, but it starts Postgres in Docker. Leave it running: Vite reloads the hub and admin after each `pnpm preview-install`, and core restarts when a robkit package's source changes. An install by itself restarts nothing. pnpm hard-links every install's packages from one shared store, which Node's watch mode takes for a change, so `robkit-core serve` watches robkit's source and not `node_modules`. When a run says it installed again, stop `pnpm dev` and start it, so each app starts with what was installed.

4. **Run create-robkit's tests** from your checkout:

   ```sh
   pnpm --filter create-robkit test
   ```

   `generate.test.ts` checks what init writes: the catalog, each stack's scripts and wiring, the CI workflow, that every `pnpm` command the install's README names is one of its scripts, and that its `tooling/eslint` is robkit's `policy.js` and what it imports, copied whole. Where a test fails because you meant the change, change the test with it. `src/install-checks.test.ts` runs the hub's, admin's and core-client's tests, lint and typecheck in a fresh install made from the templates, with no Docker, and `pnpm check` runs it too.

5. **Add a changeset** for create-robkit: a template change needs one, as a change to `src` does.

CI's whole-stack test then makes fresh installs from the templates and drives their hub, admin and apps in Chromium. On every install it also runs the install's own CI workflow: lint, the format check, typecheck, tests and the build.

### Add a stack

React + Express went in this way (stacks ticket 01). What a stack knows lives in its own files: the adapter, the template folder and the stack's whole-stack test file. Nothing else branches on its name, and the lists that do name every stack are typed by `Stack`, so the next one fails to compile or a test fails until it is added.

1. **The adapter**, unless the stack's server can use one that exists, as React SPA + Hono uses `@robkit/hono`. `pnpm new:package <name>` makes `packages/<name>` with its entry in `tooling/eslint/package-graph.js` and an edge from `tooling/repo-checks`. Model it on `packages/hono` or `packages/express`:
   - `guarded(options?)` runs `requestGuard` from `@robkit/session` on a web-standard `Request`, which reads the app's settings itself, and either sends its answer as it is or hands the app's handlers the viewer the way its server library does, typed.
   - `src/guarded.test.ts` runs `conformanceCases` from `@robkit/guard/conformance` against `fakeCore()` from `@internal/test-session`, checks the guard's 401 for a call, and takes a token through the guard's callback.
   - `src/guarded.test-d.ts` says what must and mustn't compile, and `test` and `test:unit` run `vitest run --typecheck --coverage`. Coverage thresholds start at 100.
   - A Node stack's adapter has a `/serve` entry built on `@robkit/serve`, which serves the built app in production, and a `/testing` entry that gives `@robkit/guard/testing`'s viewer builders, and `guardedAs` where the stack can run a handler without the guard. Model both on Hono's.
   - In `package-graph.js`, `dependencies` are `@robkit/guard`, `@robkit/serve` and `@robkit/session`, and `devDependencies` are `@internal/test-session` and `@robkit/input`. Add the package to `tooling/eslint/layers.test.js`'s layer rule cases and to the adapters in `AGENTS.md`'s layer rule.
   - The server library, such as `express`, goes in the catalog in `pnpm-workspace.yaml`, in the adapter's `devDependencies`, and as a peer dependency. The README's example compiles from `tooling/repo-checks`, so add it there too, and to `ignoreDependencies` for `tooling/repo-checks` in `knip.jsonc`.
   - Write the README, run `pnpm --filter @internal/repo-checks api:update`, and add a changeset. Where the server library's own words are ones `GLOSSARY.md` avoids, add an exception scoped to the adapter and the template in `tooling/repo-checks/src/glossary.ts`.
2. **The template**, `templates/stacks/<name>`. Copy the closest stack's folder and keep its shape:
   - `package.json` scripts: `dev` serves on `PORT` and answers on `<slug>.<domain>` behind the dev proxy, `build` writes `dist`, `start` is `node --run migrate && <serve the build>`, plus `migrate`, `typecheck` and `db:generate`. `dependencies` are exactly what the server imports when it runs; the production image installs nothing else.
   - The dev wiring is robkit's. A Vite app's `vite.config.ts` calls `robkit()` from `@robkit/vite` first, which the app lists under `devDependencies`, and a Next app's `next.config.ts` is `withRobkit()` from `@robkit/next/config`. Neither reads robkit's settings itself. When Vite's dev server has to run the stack's server, as it does Express's, the handoff goes in `@robkit/vite`, as `@robkit/vite/express` does, not in the adapter: no package an app runs in production may name `vite`, and `vite-stays-out.test.ts` in `tooling/repo-checks` fails one that does.
   - A page that says who is asking, records a visit through `src/visits.ts`, and links `src/styles.css`, which imports `@internal/ui/styles.css`. The whole-stack test reads its heading ("Signed in as a guest"), `data-testid="viewer-id"` and `data-testid="visits"`.
   - The Drizzle files, `AGENTS.md` for the stack (how a handler reads the viewer, serving, calling core, the database) and `CLAUDE.md`.
3. **The choice.** Add the stack to `stacks` in `src/choices.ts`, or drop its `comingLater`. Then:
   - Update the tests that list the stacks: `choices`, `usage`, `wizard`, `add-wizard` and `create-robkit-command`.
   - Add its row to `viewerOn` in `generate.test.ts`, which TypeScript asks for.
   - Name the new adapter and server library in `generate.test.ts`'s link and catalog expectations.
   - Run `pnpm --filter @internal/repo-checks api:update`: create-robkit's API report lists the stacks.
   - Add a changeset for create-robkit.
4. **The whole-stack test.** Add `tooling/e2e/src/<name>.test.ts` calling `describeJourneys("<name>")`, passing as options any journey only its example has, as Start passes `{ serverFunction: true }`. `stack-journeys.test.ts` in `tooling/repo-checks` fails until the file is there. The rest follows `readyStacks`: the suite makes an install with its example on each stack, each install adds an app on the next stack with `robkit add`, and each install runs its own CI workflow. CI runs it all on every pull request.
5. **Production.** `tooling/e2e/src/production.test.ts` adds an app on every stack but the default example's after the first deploy, builds its image, opens it over https and checks the image for packages production doesn't need. A pull request runs it once labelled `production`.
6. **Check it.** Make a linked install with `pnpm create-install ../try --stack <name>`, and in it run `pnpm lint`, `pnpm format:check`, `pnpm typecheck` and `pnpm build`. Then run `pnpm check`, and in Linux the whole-stack test (`pnpm --filter @internal/e2e test`) and the production test.
7. **Docs.** Name the stack in this README's exports, the root `README.md`'s packages, `docs/architecture.md`'s package map and `docs/testing.md`, and add a line to `.scratch/kit/map.md`.

React + Go (stacks ticket 03) is the stack whose server isn't Node, and it differs in three places. Its guard is a Go module in `go/`, a port tested against the same cases ([ADR 0013](../../docs/adr/0013-go-guard-is-a-port.md)), rather than an adapter package. Its entry in `stacks` says `ownsDatabase`, so `generate.test.ts`'s Drizzle expectations skip it, and `toolchain: "go"`, so init and `robkit add` check for Go. And its template's `go.mod` reaches the module with a `replace` that `src/go-module.ts` points at the checkout under `--link`, and at the install's copy in `vendor/robkit/go` otherwise. init and `robkit add` write that copy when they write a Go app in an install that isn't linked, so robkit's module is never fetched.

### The robkit command

The package's second command, `robkit`, runs in an install, which takes create-robkit as a dev dependency.

- `robkit check` is the install's layer rule, and the install's `lint` script runs it. It is a lint, not a boundary: `SECURITY.md` says what holds an app, and lists the known ways past the check. It skips `node_modules`, `dist`, `build`, dot-folders and symlinked folders, and refuses a relative import into one, looking at each folder along the target's path on disk. It lets one `.d.ts` file import another from there, as the `next-env.d.ts` Next writes does.
- `pnpm robkit add` adds an app. `addApp` in `src/add.ts` writes `apps/<slug>` on any ready stack, through the same `appFiles` the generator mounts the example with, or from the install's own `robkit/templates/<stack>` folder, which replaces robkit's template whole and whose files that aren't UTF-8 text keep their bytes. It writes files only. The generator catalogs every stack's dependencies, so an added app needs no new versions.
- `writeApp` in `src/write.ts` builds the app's folder in the install's `.robkit/`, which its `.gitignore` names, and renames it into `apps/` once every file is written. The runner and pnpm both read every folder in `apps/`, so a failed add leaves nothing there. In an install with its dependencies in, add then runs `pnpm install`, and then asks a running `pnpm dev` to start the app with `askDev` from `@robkit/dev/cli`, printing the address or the problem it answers with.
- `--icon` and the wizard's icon question check the icon with `readAppManifest`, so a bad one fails at once with the manifest's message.
- `robkit vendor` packs the packages a linked install uses, and the robkit packages those run on, into its `vendor/robkit`, and for an install with a Go app copies robkit's Go module to `vendor/robkit/go`, so it builds without the checkout until the packages are on npm.
- `robkit database-urls` prints each app's production `DATABASE_URL`.
- `robkit deploy` deploys the install to Coolify. `src/deploy/coolify-config.ts` reads `coolify.json`, `src/deploy/coolify-api.ts` makes each request to Coolify, `src/deploy/coolify-host.ts` reads the host before anything is written, `src/deploy/coolify-record.ts` writes and reads the record a finished deploy leaves in each application's description, and the note a started one puts there first, `src/deploy/affected-apps.ts` asks git and turbo what changed since a recorded commit, `src/deploy/coolify-deploy.ts` decides which apps deploy, syncs them and deploys core before the rest, and `deploymentOf` in `src/deploy/deployment.ts` works out each app's variables.
- `src/test/fake-coolify.ts` stands in for Coolify in the tests. It is a reading of Coolify's API and source, not a proof of it: read the real route before you make the fake answer a new call. Each route the command calls names its source in a comment there.

### The UI kit

- The UI kit is shadcn on Base UI, in the install's `packages/ui`. It is shadcn's own output, committed rather than run at init, so init needs no network and its output is stable.
- `pnpm --filter create-robkit shadcn-kit` regenerates it with the cataloged shadcn CLI and checks the dependencies shadcn adds are cataloged.
- `packages/theme/theme.css` holds the install's tokens, shadcn's variables, and only it sets them. The hub and admin draw with Tailwind classes named after them.
- The hub's and admin's screens draw every control through their app's `ui.tsx`, which draws with `packages/ui`.
- Every app draws with the kit too, the example and each one `robkit add` makes.
