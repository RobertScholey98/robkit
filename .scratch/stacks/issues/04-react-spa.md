# 04: React SPA + Hono

**What to build:** `react-spa` becomes a ready stack. The app is a React single-page app with a router of its own, and a Hono server that guards the page and answers its API under `/api`. The page's client is typed from the API's routes. Follow the checklist ticket 01 added to create-robkit's README.

R asked for a new frontend template on 2026-12-23 and left the choice of stack to the build.

**Why this one.** React + Hono draws its pages on the server and sends the browser no scripts. Start and Next.js do both sides in one framework. React + Go is the only stack with a client-side app, and it needs Go. An app that stays open and changes in place, such as a board or a player, had no all-TypeScript stack that keeps the page and the API apart.

**The template.** `templates/stacks/react-spa`:
- The server is `src/server.ts` on `@robkit/hono`, with the API in `src/api.ts` and the queries in `src/visits.ts`.
- The page is in `src/client`, on TanStack Router, with a page at `/` and one at `/visits`. It calls the API with `hc` from `hono/client`, through `sessionFetch`.
- It adds no dependency to the install's catalog.

**Blocked by:** 01

**Status:** done

- [x] init `--stack react-spa` and `robkit add --stack react-spa` make a working app, and both wizards offer it
- [x] The guard covers the page and the API, and a lapsed session in a call from the page returns to that page
- [x] A route that changes what it answers fails the page's typecheck
- [x] An address inside the app opens on its own, and a call to no route is a 404
- [x] The generated app passes the install's lint, typecheck, test, format check, build and `robkit check`
- [x] The whole-stack journeys pass with the stack as the example and as the added app
- [x] The production test serves the app over https
- [x] The docs site has a guide for it, and every page that switches by stack names it

## Comments

### What I chose, and why

Chosen in the build, awaiting R's review.

- **No new adapter.** The server is Hono, so it uses `@robkit/hono`, and the page calls it through `sessionFetch` from `@robkit/react`, as the Go page does. The only package whose code changed is create-robkit.
- **A typed client.** `src/api.ts` chains its routes and exports their type. `hc<Api>` reads it in the page, which imports nothing else from the server's code. Renaming a field in `/api/me` failed `pnpm typecheck` in `home.tsx`.
- **TanStack Router, with routes written in code.** The catalog had it for Start. `router.tsx` lists the routes, so the app has no generated route tree and no router plugin.
- **The page goes out behind the guard.** `src/server.ts` answers every address but `/api/*` and `/assets/*` with the page. Vite fills `index.html` in under `pnpm dev`, and production reads `dist/index.html`. The built scripts are public, as on the other Hono stack.
- **Node runs the server from `src`.** Only the page is built, so `robkit()` takes no `serve`. The server's files are plain TypeScript, with no JSX.
- **The API takes its queries as an argument.** `api(visits)` gets the database's from the server and a list from a test. So `app.test.tsx` draws the page against the real API, behind `guardedAs`, with no database.
- **Third in the list,** after React + Hono. The added-app cycle is now start, react-hono, react-spa, express, next, go.

### Proof

On macOS, 2026-12-23. Nothing is pushed, so CI hasn't run.

- Red first: 12 create-robkit tests failed on the old `choices.ts`.
- The template's own tests: 10 passed. In a throwaway install after `robkit vendor`, `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm build` passed. `pnpm lint` runs `robkit check`.
- The guide's own steps, applied to that app: 12 tests passed, and types and lint were clean.
- Whole-stack journeys: the React SPA install passed 15 and skipped 6 that are for other stacks. The React + Hono install, which adds a React SPA app, passed 13 and failed the accessibility journey, because a commit in the checkout restarted its core during a sign-in. Run again with nothing else going, that journey passed.
- The production test, narrowed to the Start example and an added React SPA app: 20 passed.
- The built app against a fake core: `/visits` and `/a/deep/one` answered the page, `/api/nope` and `/assets/old-1234.js` a 404, a signed-out page load went to core and back to the same address, and a sibling app's POST got a 403.
- A clean clone of the branch: the format check, knip, and every lint and typecheck passed. So did the repo checks (396 tests) and `@robkit/dev` (170). create-robkit passed 570 and failed 2, which fail on `main` too. The docs site's suite passed all 638 in the checkout.

### Not verified

- The full production test, which builds five added apps at once. It ran with one, to leave memory for the other containers on the machine.
- The Start, Express, Next.js and Go installs' journeys. What each one adds didn't change.
- `src/install-checks.test.ts` in the whole-stack suite. See the first note below.

### For other tickets

- **`tsc` crashes in a linked install on `main`.** TypeScript 6.0.3 stops with "Debug Failure" in admin's typecheck. A newer `tsx` came out, so pnpm gives Vite two sets of types. create-robkit's `install-checks.test.ts` fails on it, and CI's gate probably will too. An install after `robkit vendor` isn't affected.
- `vendor.test.ts`'s "packs what a linked package runs on" also fails on `main` on this Mac. I didn't look into why.
- Don't commit while a whole-stack journey runs from the same checkout. The hook rewrites files, and core restarts when one changes.
