---
"@robkit/dev": patch
---

`robkit-dev` prints through `runCommand`'s print, like robkit's other commands. A variable that won't do is a `CommandProblem`, so it prints alone and exits 1 as before. The lines saying an app stopped now go to stdout.
