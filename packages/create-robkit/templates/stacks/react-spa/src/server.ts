import { readFile } from "node:fs/promises";
import { guarded, type GuardedEnv } from "@robkit/hono";
import { Hono } from "hono";
import type { ViteDevServer } from "vite";
import { api } from "./api.ts";
import { visits } from "./visits.ts";

interface ServerEnv extends GuardedEnv {
  /** Under pnpm dev, devServer() in vite.config.ts hands the app Vite. */
  Bindings: { vite?: ViteDevServer };
}

const app = new Hono<ServerEnv>();

// The guard reads the app's slug and core's address, which pnpm dev and
// robkit deploy set. The rule is the one the owner set for this app in
// admin.
app.use(guarded());

// The API, with visits kept in the database.
app.route("/api", api(visits));

// A GET for a route the API doesn't have, or for a script only an older
// build had, is a 404, not the page.
app.get("/api/*", (c) => c.notFound());
app.get("/assets/*", (c) => c.notFound());

// Every other address gets the page, whose router draws what is there, so
// a link into the app opens. Under pnpm dev, Vite fills in index.html. In
// production, the page is the one vite build wrote.
app.get("*", async (c) => {
  const { vite } = c.env;
  return c.html(
    vite
      ? await vite.transformIndexHtml(
          c.req.path,
          await readFile("index.html", "utf8"),
        )
      : await readFile("dist/index.html", "utf8"),
  );
});

export default app;
