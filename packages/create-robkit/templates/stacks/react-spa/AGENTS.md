# This app

A React single-page app and its Hono API in a robkit install. The page runs in the browser and calls the API, which answers under `/api`. Its folder name is its slug: it answers on `<slug>.<domain>`, which is `<slug>.robkit.localhost:3000` under `pnpm dev`, and its Postgres role and schema share the name. The install's root `AGENTS.md` states the layer rule, and `pnpm lint` checks it.

## The viewer

`src/server.ts` is the Hono server. Its first middleware is `guarded` from `@robkit/hono`, then it mounts the API from `src/api.ts` under `/api`, and it answers every other address with the page. Before any handler runs, the guard checks the session and this app's access rule, and sends anyone who may not open the app to sign in. Handlers read who is asking as `c.var.viewer`:

```ts
.get("/me", async (c) => {
  const { viewer } = c.var;
  // ...
})
```

A viewer is `{ kind: "owner", id }`, `{ kind: "guest", id, roles }`, or `{ kind: "nobody" }` in an app open to anyone. Key a viewer's data by `viewer.id`. Never read the session cookie or verify the token yourself. The token is the app's own: core mints it for this app's slug, and no other app or core accepts it. Paths under `/_robkit/` are the guard's, so give no route one.

The page is built once for everyone, and its scripts are public. Decide what a viewer may see or do in the API, never in the page alone.

## Calling the API

`src/client/api.ts` is the page's client. `hc<Api>` from `hono/client` types it from the routes in `src/api.ts`, so a route that changes what it answers fails `pnpm typecheck` in the page that reads it:

```ts
const { visits } = await parseResponse(api.me.$get());
```

- Chain each route in `src/api.ts` onto the one before it. A route added in a statement of its own works, but the client doesn't know it.
- Import only types from `src/api.ts` into `src/client`. Anything else would put the server's code in the page.
- `parseResponse` from `hono/client` answers the body, typed, and throws when the status isn't a 2xx.
- JSON has no dates. A `Date` a route answers with arrives as ISO text, and its type says so.
- Make every call from the page with this client. It calls through `sessionFetch` from `@robkit/react`. A call whose session has lapsed gets a 401 rather than a redirect, and `sessionFetch` sends the browser through core's refresh and back to the page. It gives up after 30 seconds.

## The page

TanStack Router draws the page. `src/client/router.tsx` lists the routes, and each route's `loader` calls the API before its component draws. To add a page:

1. Write its component in a file of its own in `src/client`. Read what the loader answered with `getRouteApi("<path>").useLoaderData()`.
2. Add its route to `src/client/router.tsx`, and to `routeTree` there.

Export only components from a component's file. Then Vite's hot updates redraw it in place, and the page keeps its state.

After a write, `await router.invalidate()` runs the loaders again, so the page shows what the server now has. `src/client/layout.tsx` holds what every page shares: the layout, and what shows while a loader runs, when it fails, and at an address no route has.

## Changing state

A browser sends this app's cookie with a form posted from any app beside it, since they share a domain. So the guard refuses a write from another origin with a 403 before any handler runs. A write is any request but a GET, HEAD or OPTIONS. The guard can't protect a GET, which a link or an image on another app can send, so change state only on POST, PUT, PATCH or DELETE. Record nothing in a `.get` handler or a loader.

A WebSocket the server upgrades outside Hono's middleware never reaches the guard. If you add one, check its `Origin` against this app's own origin before you accept it.

## Who may frame it

The guard sends `X-Frame-Options: SAMEORIGIN` with every answer it lets through, so only this app's own pages can put it in a frame. A frame from any app beside it would carry the viewer's cookies. To let another origin frame a page, such as the hub, send `Content-Security-Policy: frame-ancestors 'self' https://hub.<domain>` with it, and a browser follows that instead. To refuse every framer, this app included, send `frame-ancestors 'none'`.

Set it in the handler, with `c.header("Content-Security-Policy", ...)`, or in middleware after `guarded`. Don't set `X-Frame-Options` yourself. Use `frame-ancestors`, which works the same on every stack.

## Serving

- `pnpm dev` runs Vite. `devServer()` in `vite.config.ts` hands every request Vite doesn't answer itself to the Hono app in `src/server.ts`, and gives it Vite as `c.env.vite`. The page's handler has Vite fill in `index.html`, so the page updates as you edit it. Don't listen in `src/server.ts`.
- `pnpm build` builds `index.html` and what it loads into `dist`. Node runs the server from `src` as it is, so the server's files are plain TypeScript, with no JSX and no import that only Vite understands. The production image runs the `start` script, which migrates and then serves.
- `src/serve.ts` calls `serve(server)` from `@robkit/hono/serve`. It listens on `HOST` and `PORT`, answers `dist/assets` under `/assets` and this app's `public` folder at the root, hands every other request to the app, and stops on SIGTERM. It returns the Node server, so a WebSocket server can attach to it. Put code of your own before the call.
- Built files are public. `serve` answers `dist/assets`, and every file in `public`, before the guard runs, so put nothing there that a viewer shouldn't see. The page itself, `dist/index.html`, goes out behind the guard.
- `dependencies` are what the server imports when it runs. The production image installs only those, so a package the server needs that sits in `devDependencies` is missing there. The page's packages, such as React, are built into its scripts, so they are `devDependencies`.

## Testing

`pnpm test` runs Vitest, which loads `vite.config.ts` as `pnpm dev` does. A test needs no database, no core and no `pnpm dev`. A test runs with no `pnpm dev` behind it, so the app's `.env` doesn't reach `process.env`. A test that needs a setting sets it, with `vi.stubEnv`.

- `appAs(viewer, visits)` in `src/test/app-as.ts` mounts the API behind `guardedAs(viewer)` from `@robkit/hono/testing` instead of `guarded()`, so every request is that viewer's. `owner()`, `guest({ roles: ["family"] })` and `nobody()`, from the same entry, build the viewer. `visitsInMemory()` stands in for the database. Give a new route what it stores the same way, as an argument to `api`.
- `src/api.test.ts` sends the API requests.
- `src/client/app.test.tsx` draws the page in happy-dom at an address, and answers its calls from `appAs`. So the page and the API are tested together, with no server.
- Neither imports `src/server.ts`. `guarded()` reads its settings as the server loads, and stops the run when one is missing.

`guardedAs` serves only in a test run. In the app's image, under `pnpm dev` and in a server started by hand it refuses every request, so it never stands in for the guard in a server.

## Calling core

The guard already asks core for what it needs: core's public key and this app's access rule. The owner sets who may open the app in admin. The `robkit` field in `package.json` is only the rule core starts from. If the app needs more from core, call it over HTTP from the server at `process.env.ROBKIT_CORE_URL`. Never import `@robkit/core`.

## Environment

The guard reads `ROBKIT_APP` and `ROBKIT_CORE_URL` itself, so `guarded()` takes no settings. When one is missing or won't do, it prints what to fix and stops the app. Don't read them for the guard yourself.

`vite.config.ts` calls `robkit()` from `@robkit/vite` first, which sets the dev server up for `pnpm dev`: it listens on `PORT`, answers `<slug>.<domain>`, and stops the dev server as it starts, with the same message, when `ROBKIT_APP` or `ROBKIT_CORE_URL` is missing. It changes nothing under Vitest or for a build. The rest of the config, such as Tailwind, is the app's own.

- `ROBKIT_APP` is the app's slug.
- `ROBKIT_CORE_URL` is core's origin.
- `DATABASE_URL` connects as the app's own Postgres role. Only an app with a `migrate` script gets one.

The app's own settings, such as an API key, go in its `.env`, which git ignores. `pnpm dev` loads it for this app alone as it starts, so an edit waits for the next `pnpm dev`. Commit an `.env.example` that names each setting. The install's `AGENTS.md` says what the file can't set, and where the settings go in production. Vite writes a `VITE_*` value into the page when it builds the app, and Docker builds an image without the `.env`, so in production the page doesn't have it. Read the setting on the server and hand it to the page in the API's answer instead.

The app's queries are in `src/visits.ts`. The server hands them to `api(visits)` in `src/api.ts`.

## The database

The app talks to Postgres with Drizzle over `DATABASE_URL`, as its own role. The role has the app's own schema first on its search path, so a table named without a schema lands there. The role can't reach core's schema or another app's.

- `src/schema.ts` declares the tables. Use `pgTable`, never `pgSchema`: the app's schema is the role's, and naming another one fails.
- `src/database.ts` gives queries the database with `appDatabase(schema)` from `@robkit/drizzle`, which connects on first use. `src/visits.ts` shows a query.
- `drizzle/` holds the migrations. After changing `src/schema.ts`, run `pnpm db:generate` to write the next one, and commit it. Never edit a migration that has run. With `pnpm dev` running, run `pnpm robkit migrate <slug>` in the install's folder to apply it without a restart. The app keeps its connection and its password.

The `migrate` script runs `robkit-migrate`, from `@robkit/drizzle`, which applies the migrations that haven't run yet. `pnpm dev`, and the app's container as it starts, run it after the app's schema and role exist and before the app serves. It keeps its journal table in the app's schema, and two containers that start together apply each migration once. If you set `out` in `drizzle.config.ts` to another folder, name it in the script: `robkit-migrate <folder>`.

## Upgrading robkit

`pnpm robkit upgrade` moves the `@robkit/*` packages this app runs on to a newer version, and never rewrites a file in this folder. When a new robkit changes what an app should hold, the changelog it prints says what to change here by hand.
