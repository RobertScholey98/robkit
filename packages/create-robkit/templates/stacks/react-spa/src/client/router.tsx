import {
  createRootRoute,
  createRoute,
  createRouter,
  type RouterHistory,
} from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { api } from "./api.ts";
import { Home } from "./home.tsx";
import { LatestVisits } from "./latest-visits.tsx";
import { Failed, Layout, Loading, NotFound } from "./layout.tsx";

// The page's routes. A loader calls the API before its page draws, and
// parseResponse throws when the call fails, which draws Failed. To add a
// page, add its route here and to routeTree.

const root = createRootRoute({
  component: Layout,
  notFoundComponent: NotFound,
});

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  loader: () => parseResponse(api.me.$get()),
  component: Home,
});

const latestVisits = createRoute({
  getParentRoute: () => root,
  path: "/visits",
  loader: () => parseResponse(api.visits.$get()),
  component: LatestVisits,
});

const routeTree = root.addChildren([home, latestVisits]);

/** The page's router. A test gives it a `history` of its own. */
export function appRouter(history?: RouterHistory) {
  return createRouter({
    routeTree,
    defaultErrorComponent: Failed,
    defaultPendingComponent: Loading,
    ...(history && { history }),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof appRouter>;
  }
}
