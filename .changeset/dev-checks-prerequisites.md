---
"@robkit/dev": patch
---

`robkit-dev` checks Node and pnpm before it starts anything, as it already checks Docker. A Node older than the install's `engines.node`, a pnpm older than its `packageManager`, or no pnpm at all each stop it with a line that says what to install.
