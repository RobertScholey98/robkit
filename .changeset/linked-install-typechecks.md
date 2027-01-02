---
"create-robkit": patch
---

An install made with `--link` passes `pnpm typecheck` again. It starts from the checkout's `pnpm-lock.yaml`, so pnpm resolves what the two share, such as Vite's optional `tsx`, to the checkout's versions, and it keeps `@opentelemetry/api` away from its drizzle-orm, which the checkout's goes without.
