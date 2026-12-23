import { count, desc, eq } from "drizzle-orm";
import { database } from "./database.ts";
import { visit } from "./schema.ts";

/**
 * How the API stores and reads visits.
 *
 * - Server: passes `visits`, below.
 * - Test: passes its own, so it needs no database.
 */
export interface Visits {
  /** Records a visit by `viewerId`. */
  record(viewerId: string): Promise<void>;
  /** How many visits `viewerId` has made. */
  count(viewerId: string): Promise<number>;
  /** When `viewerId` last visited, latest first, five at most. */
  latest(viewerId: string): Promise<Date[]>;
}

/** Visits in the app's database. */
export const visits: Visits = {
  async record(viewerId) {
    await database().insert(visit).values({ viewer: viewerId });
  },
  async count(viewerId) {
    const [counted] = await database()
      .select({ visits: count() })
      .from(visit)
      .where(eq(visit.viewer, viewerId));
    return counted?.visits ?? 0;
  },
  async latest(viewerId) {
    const rows = await database()
      .select({ at: visit.at })
      .from(visit)
      .where(eq(visit.viewer, viewerId))
      .orderBy(desc(visit.at))
      .limit(5);
    return rows.map((row) => row.at);
  },
};
