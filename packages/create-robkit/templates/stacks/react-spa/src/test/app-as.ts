import type { GuardedEnv, Viewer } from "@robkit/hono";
import { guardedAs } from "@robkit/hono/testing";
import { Hono } from "hono";
import { api } from "../api.ts";
import { visitorId, type Visits } from "../visits.ts";

/**
 * A stand-in for the database. Keeps visits in a list.
 *
 * Pushing to `recorded` yourself? Add the oldest visit first. `latest`
 * trusts the list's order.
 */
export function visitsInMemory(): Visits & {
  recorded: { by: string; at: Date }[];
} {
  const recorded: { by: string; at: Date }[] = [];
  const by = (viewer: Viewer) =>
    recorded.filter((visit) => visit.by === visitorId(viewer));
  return {
    recorded,
    record: (viewer) => {
      recorded.push({ by: visitorId(viewer), at: new Date() });
      return Promise.resolve();
    },
    count: (viewer) => Promise.resolve(by(viewer).length),
    latest: (viewer) =>
      Promise.resolve(
        by(viewer)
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
