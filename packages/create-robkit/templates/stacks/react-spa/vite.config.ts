import devServer from "@hono/vite-dev-server";
import { robkit } from "@robkit/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Under pnpm dev:
// - robkit() puts the dev server behind pnpm dev's proxy.
// - Every request except Vite's own goes through the Hono app, so the guard
//   sees page loads.
// - injectClientScript is off because src/server.ts already adds Vite's
//   client script. On would add it twice.
//
// vite build writes:
// - the page to dist/index.html
// - scripts and styles to dist/assets
export default defineConfig({
  plugins: [
    robkit(),
    devServer({ entry: "src/server.ts", injectClientScript: false }),
    react(),
    tailwindcss(),
  ],
});
