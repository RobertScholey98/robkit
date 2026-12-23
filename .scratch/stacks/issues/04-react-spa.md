# 04: React SPA + Hono

**What to build:** `react-spa` becomes a ready stack. The app is a React single-page app with a router of its own, and a Hono server that guards the page and answers its API under `/api`. The page's client is typed from the API's routes. Follow the checklist ticket 01 added to create-robkit's README.

R asked for a new frontend template on 2026-12-23 and left the choice of stack to the build.

**Why this one.** React + Hono draws its pages on the server and sends the browser no scripts. Start and Next.js do both sides in one framework. React + Go is the only stack with a client-side app, and it needs Go. An app that stays open and changes in place, such as a board or a player, had no all-TypeScript stack that keeps the page and the API apart.

**The template.** `templates/stacks/react-spa`:
- The server is `src/server.ts` on `@robkit/hono`, with the API in `src/api.ts` and the queries in `src/visits.ts`.
- The page is in `src/client`, on TanStack Router, with a page at `/` and one at `/visits`. It calls the API with `hc` from `hono/client`, through `sessionFetch`.
- It adds no dependency to the install's catalog.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] init `--stack react-spa` and `robkit add --stack react-spa` make a working app, and both wizards offer it
- [ ] The guard covers the page and the API, and a lapsed session in a call from the page returns to that page
- [ ] A route that changes what it answers fails the page's typecheck
- [ ] An address inside the app opens on its own, and a call to no route is a 404
- [ ] The generated app passes the install's lint, typecheck, test, format check, build and `robkit check`
- [ ] The whole-stack journeys pass with the stack as the example and as the added app
- [ ] The production test serves the app over https
- [ ] The docs site has a guide for it, and every page that switches by stack names it
