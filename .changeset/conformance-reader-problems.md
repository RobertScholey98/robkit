---
"@robkit/guard": patch
---

`readConformanceCases` returns an `InputProblem` for a bad case rather than throwing, like every other reader. `conformanceCases` reads the shipped cases with `orThrow`, so a bad one still fails as it loads.
