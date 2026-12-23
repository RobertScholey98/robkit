import type { GuardedEnv, Viewer } from "@robkit/hono";
import { Hono } from "hono";
import type { Visits } from "./visits.ts";

/**
 * The app's API, served under /api.
 *
 * - Who is asking: the viewer the guard set.
 * - Where visits go: `visits`. The server passes the database, a test
 *   passes a list.
 *
 * Adding a route? Chain it onto the one before. The page's client
 * (src/client/api.ts) can't see a route added on its own.
 */
export function api(visits: Visits) {
  return (
    new Hono<GuardedEnv>()
      // Who is asking, and their visit count.
      //
      // Keep GETs read-only. The guard can block another app's POST, but
      // not its link, and a link sends a GET.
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
 * The id visits are kept under.
 *
 * Signed-out visitors all share "nobody". Only an open app lets them in.
 */
function visitorId(viewer: Viewer): string {
  return viewer.kind === "nobody" ? "nobody" : viewer.id;
}
