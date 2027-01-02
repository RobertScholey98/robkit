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

// The guard decides who gets in, by the rule the owner set in admin.
// pnpm dev and robkit deploy give it the app's slug and core's address.
app.use(guarded());

// The API, with visits kept in the database.
app.route("/api", api(visits));

// These are 404s, not the page:
// - a GET for an API route that doesn't exist
// - a GET for a script only an older build had
app.get("/api/*", (c) => c.notFound());
app.get("/assets/*", (c) => c.notFound());

// Every other address gets the page. The page's router picks what to draw,
// so links into the app work.
//
// - pnpm dev: Vite fills in index.html.
// - Production: serve the file vite build wrote.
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
