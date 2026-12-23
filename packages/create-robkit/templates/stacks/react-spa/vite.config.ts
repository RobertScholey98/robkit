import devServer from "@hono/vite-dev-server";
import { robkit } from "@robkit/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// robkit() sets the dev server up behind pnpm dev's proxy. Every request
// but Vite's own goes through the Hono app, so the guard sees page loads.
// The app has Vite fill in index.html, which adds Vite's client, so
// devServer() leaves it out. vite build writes the page to dist/index.html
// and its scripts and styles to dist/assets.
export default defineConfig({
  plugins: [
    robkit(),
    devServer({ entry: "src/server.ts", injectClientScript: false }),
    react(),
    tailwindcss(),
  ],
});
