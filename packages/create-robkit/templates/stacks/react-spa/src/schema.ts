import { index, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

// A table with no schema named goes in the app's own schema. The app's
// database role looks there first.

/** One row per visit recorded, by whoever pressed "Visit again". */
export const visit = pgTable(
  "visit",
  {
    id: serial().primaryKey(),
    // The guard gives us the owner's id, a guest's access code id, or
    // nobody. The app can keep a history without reading core's tables.
    viewer: text().notNull(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Postgres can scan one viewer's visits backwards for the latest five.
    index("visit_by_viewer").on(table.viewer, table.at),
  ],
);
