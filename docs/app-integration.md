# Add a Hono app by hand

Add a public clock to an existing robkit install with two files. It returns the UTC time and the viewer's kind. It needs no page, build step or database of its own. Core still needs Postgres.

`robkit add` offers stacks it can generate. The runner can also start an app you write yourself. This example uses the existing [Hono adapter](../packages/hono/README.md). You supply the files and keep them up to date. If you use another server, you must arrange for the guard to run before your handlers.

## Run the clock

Use Node 24, pnpm 11 and Docker with Compose on Linux, macOS or WSL. Stop `pnpm dev` first. From the root of your install, create a new folder called `apps/clock` and save these two files in it.

### `apps/clock/package.json`

```json
{
  "name": "@internal/clock-app",
  "private": true,
  "type": "module",
  "robkit": {
    "access": {
      "kind": "open"
    }
  },
  "scripts": {
    "dev": "node server.js",
    "start": "node server.js"
  },
  "dependencies": {
    "@robkit/hono": "catalog:",
    "hono": "catalog:"
  }
}
```

### `apps/clock/server.js`

```js
import { guarded } from "@robkit/hono";
import { serve } from "@robkit/hono/serve";
import { Hono } from "hono";

const app = new Hono();
app.use(guarded());
app.get("/", (c) =>
  c.json({ time: new Date().toISOString(), viewer: c.var.viewer.kind }),
);

serve(app);
```

### Start the install

Run these commands from the install's root.

```sh
pnpm install --no-frozen-lockfile
pnpm dev
```

In another terminal, ask through the proxy. Use the domain and port the runner prints if yours differ.

```sh
curl --resolve clock.robkit.localhost:3000:127.0.0.1 http://clock.robkit.localhost:3000/
curl --resolve core.robkit.localhost:3000:127.0.0.1 http://core.robkit.localhost:3000/apps/clock/access
```

The first answer looks like `{"time":"2027-01-02T12:00:00.000Z","viewer":"nobody"}`. The second shows the rule in core's catalog, initially `{"kind":"open"}`. Anyone can read the clock. For private data, leave out `robkit.access` before the first run to start owner-only. For an existing app, change the rule in admin.

## How the two files work

- **Discovery.** The runner looks for `apps/<slug>/package.json`. The folder sets the subdomain. Pick an unused slug of up to 63 lowercase letters and digits, starting with a letter. Avoid `core`, `hub`, `admin`, `public` and `postgres`. Restart the runner after adding a folder by hand.
- **Workspace.** The install's `pnpm-workspace.yaml` includes `apps/*` and already lists `hono` and `@robkit/hono` in its catalog. `package.json` takes both as runtime dependencies with `catalog:`. Commit the updated lockfile with the app. The optional `robkit` manifest gives core the initial access rule and can also set an icon.
- **Startup.** The runner runs `scripts.dev` in the app folder. In `server.js`, `guarded()` reads `ROBKIT_APP` and `ROBKIT_CORE_URL` and runs before `GET /`. It checks the rule and supplies `c.var.viewer`. The handler returns only its kind alongside the time. `serve(app)` listens on the assigned `HOST` and `PORT`. Files in `public` and built assets in `dist/assets` are served before the guard. Keep private files out of both.

## What changes with a database or an image

| Where          | Clock                                                                                                                                                        | Generated React with Hono example                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`     | Runs Node directly. Without `scripts.migrate`, the runner skips the app's schema, login role and `DATABASE_URL`.                                             | The runner provisions a schema and role, runs `migrate`, then starts Vite. Both scripts get the app's `DATABASE_URL`. |
| Install image  | The Dockerfile selects `@internal/<slug>-app` for pruning and building. Clock has no build task. Its `scripts.start` runs Node with production dependencies. | `build` produces the server and client files. `start` runs migrations before serving the built app.                   |
| Coolify deploy | Core gets the catalog entry. The host needs no `CLOCK_DATABASE_URL`.                                                                                         | Core gets the app in `ROBKIT_DATABASES` too. The host supplies `EXAMPLE_DATABASE_URL` as the app's `DATABASE_URL`.    |

Adding `scripts.migrate` opts an app into provisioning. Restart dev after changing it. For an image, make sure `start` runs any migrations and that their dependencies survive the production install. The [clock test](../tooling/e2e/src/clock.test.ts) runs the files above in a fresh linked install and checks the database URL names locally. It does not build an image or deploy the app.
