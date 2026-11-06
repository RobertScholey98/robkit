---
"@robkit/input": patch
---

`runCommand` hands each command a `Print`, `printToConsole` unless its new third argument says otherwise, so every command prints through one function.
