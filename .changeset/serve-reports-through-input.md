---
"@robkit/serve": patch
---

`serve()` and `listenUntilStopped()` print and report through `@robkit/input`. A fault's message goes to stderr on one line and its cause follows on the next, as every other robkit package writes them.
