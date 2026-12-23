import type { GuardedEnv, Viewer } from "@robkit/hono";
import { guardedAs } from "@robkit/hono/testing";
import { Hono } from "hono";
import { api } from "../api.ts";
import type { Visits } from "../visits.ts";

/**
 * Visits kept in a list, in place of the database. `latest` takes the list's
 * order for time order, so a test that pushes to `recorded` pushes the
 * earliest visit first.
 */
export function visitsInMemory(): Visits & {
  recorded: { by: string; at: Date }[];
} {
  const recorded: { by: string; at: Date }[] = [];
  const by = (viewerId: string) =>
    recorded.filter((visit) => visit.by === viewerId);
  return {
    recorded,
    record: (viewerId) => {
      recorded.push({ by: viewerId, at: new Date() });
      return Promise.resolve();
    },
    count: (viewerId) => Promise.resolve(by(viewerId).length),
    latest: (viewerId) =>
      Promise.resolve(
        by(viewerId)
          .map((visit) => visit.at)
          .reverse()
          .slice(0, 5),
      ),
  };
}

/** The app's API as the server mounts it, with `viewer` asking. */
export function appAs(viewer: Viewer, visits: Visits) {
  const app = new Hono<GuardedEnv>();
  app.use(guardedAs(viewer));
  app.route("/api", api(visits));
  return app;
}
