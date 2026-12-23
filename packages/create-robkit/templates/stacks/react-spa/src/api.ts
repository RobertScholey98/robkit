import type { GuardedEnv, Viewer } from "@robkit/hono";
import { Hono } from "hono";
import type { Visits } from "./visits.ts";

/**
 * The app's API, which the server answers under /api. Its routes read the
 * viewer the guard set, and store visits through `visits`. The server
 * passes one backed by the database, and a test one backed by a list.
 *
 * Chain each route onto the one before it. The page's client, in
 * src/client/api.ts, gets its types from what this returns, so it can't see
 * a route added in a statement of its own.
 */
export function api(visits: Visits) {
  return (
    new Hono<GuardedEnv>()
      // Who is asking, and how many visits they have made. Neither GET
      // records anything. The guard refuses another app's POST, but it
      // can't refuse a link, which sends a GET.
      .get("/me", async (c) => {
        const { viewer } = c.var;
        const viewerId = visitorId(viewer);
        return c.json({
          kind: viewer.kind,
          viewerId,
          visits: await visits.count(viewerId),
        });
      })
      .get("/visits", async (c) =>
        c.json({ latest: await visits.latest(visitorId(c.var.viewer)) }),
      )
      // Records a visit, and answers how many that makes.
      .post("/visits", async (c) => {
        const viewerId = visitorId(c.var.viewer);
        await visits.record(viewerId);
        return c.json({ visits: await visits.count(viewerId) });
      })
  );
}

/** The API's routes, with what each takes and answers. */
export type Api = ReturnType<typeof api>;

/**
 * The id visits are kept under. Everyone who isn't signed in, which only an
 * open app lets through, shares "nobody".
 */
function visitorId(viewer: Viewer): string {
  return viewer.kind === "nobody" ? "nobody" : viewer.id;
}
