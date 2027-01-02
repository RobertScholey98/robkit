import type { Viewer } from "@robkit/hono";
import { count, desc, eq } from "drizzle-orm";
import { database } from "./database.ts";
import { visit } from "./schema.ts";

/**
 * The id visits are kept under.
 *
 * - Guests keep their history when the owner changes their roles in admin.
 * - Signed-out visitors all share "nobody". Only an open app lets them in.
 */
export function visitorId(viewer: Viewer): string {
  return viewer.kind === "nobody" ? "nobody" : viewer.id;
}

/**
 * How the API stores and reads visits.
 *
 * - Server: passes `visits`, below.
 * - Test: passes its own, so it needs no database.
 */
export interface Visits {
  /** Records a visit by the viewer the guard let in. */
  record(viewer: Viewer): Promise<void>;
  /** How many visits this viewer has made. */
  count(viewer: Viewer): Promise<number>;
  /** When they last visited, latest first, five at most. */
  latest(viewer: Viewer): Promise<Date[]>;
}

/** Visits in the app's database. */
export const visits: Visits = {
  async record(viewer) {
    await database()
      .insert(visit)
      .values({ viewer: visitorId(viewer) });
  },
  async count(viewer) {
    const [counted] = await database()
      .select({ visits: count() })
      .from(visit)
      .where(eq(visit.viewer, visitorId(viewer)));
    return counted?.visits ?? 0;
  },
  async latest(viewer) {
    const rows = await database()
      .select({ at: visit.at })
      .from(visit)
      .where(eq(visit.viewer, visitorId(viewer)))
      .orderBy(desc(visit.at))
      .limit(5);
    return rows.map((row) => row.at);
  },
};
