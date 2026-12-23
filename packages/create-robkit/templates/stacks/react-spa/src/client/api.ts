import { sessionFetch } from "@robkit/react";
import { hc } from "hono/client";
import type { Api } from "../api.ts";

/**
 * Calls the app's API, typed from its routes in src/api.ts, so a route
 * that changes what it answers fails `pnpm typecheck` in the page that
 * reads it. When the session has lapsed, `sessionFetch` sends the browser
 * to sign in and back to the page.
 */
export const api = hc<Api>("/api", { fetch: sessionFetch });
