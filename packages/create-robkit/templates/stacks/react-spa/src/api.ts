import type { GuardedEnv, Viewer } from "@robkit/hono";
import { Hono } from "hono";
import type { Visits } from "./visits.ts";

/**
 * The app's API, which the server answers under /api. Its routes read the
 * viewer the guard set, and store visits through `visits`, which the
 * server passes and a test stands in for.
 *
 * Chain each route onto the one before it. The page's client, in
 * src/client/api.ts, gets its types from what this returns.
 */
export function api(visits: Visits) {
  return (
    new Hono<GuardedEnv>()
      // Who is asking, and how many visits they have made. A GET changes
      // nothing, since the guard can't protect one from another app's link.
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

/** Whose visits these are: the viewer's id, or "nobody" in an open app. */
function visitorId(viewer: Viewer): string {
  return viewer.kind === "nobody" ? "nobody" : viewer.id;
}
