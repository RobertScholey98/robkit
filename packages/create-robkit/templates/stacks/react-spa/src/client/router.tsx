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

// The page's routes.
//
// How a page loads:
// 1. Its loader calls the API.
// 2. The page draws. If the call failed, parseResponse throws and Failed
//    draws.
//
// To add a page: add its route below, then add it to routeTree.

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
