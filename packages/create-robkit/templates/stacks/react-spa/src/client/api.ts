import { sessionFetch } from "@robkit/react";
import { hc } from "hono/client";
import type { Api } from "../api.ts";

/**
 * The page's way to call the API.
 *
 * - Typed from src/api.ts. Change what a route answers, and `pnpm typecheck`
 *   fails in the page that reads it.
 * - Session lapsed? `sessionFetch` sends the browser to sign in, then back.
 */
export const api = hc<Api>("/api", { fetch: sessionFetch });
