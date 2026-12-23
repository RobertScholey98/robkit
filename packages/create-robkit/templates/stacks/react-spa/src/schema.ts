import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

// A table with no schema named goes in the app's own schema. The app's
// database role looks there first.

/** One row per visit recorded, by whoever pressed "Visit again". */
export const visit = pgTable("visit", {
  id: serial().primaryKey(),
  viewer: text().notNull(),
  at: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
