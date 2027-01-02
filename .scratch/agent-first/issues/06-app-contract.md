# 06. Separate required conventions from optional app dependencies

**Status:** needs-triage

[GitHub issue #166](https://github.com/RobertScholey98/robkit/issues/166)

Clarify which parts of the generated stack are platform requirements, which are conventions, and which can be omitted.

## Acceptance criteria

- [ ] Inventory the generated stacks against the runtime, UI, scripts, storage and deployment requirements. Link each requirement to code or a check.
- [ ] Explain how to omit a layer, replace a component or keep a custom frontend, including upgrade implications.
- [ ] Identify starter material that belongs in test fixtures or separate examples. Do not remove existing stack coverage.

## Comments

[Review clarification for #174](https://github.com/RobertScholey98/robkit/issues/166#issuecomment-8306983995): make the JSON-only opt-out actionable for `react-hono`. Explain which modules and imports have to change if moving from Vite to Node directly. A `.ts` entry that still imports `.tsx` will not run that way. Account for the remaining Vite config/plugins and tests as well as the build script, preserve the guard and distinguish removing the frontend from removing storage. Point to the two-file clock for the shortest path. Verify the instructions in a disposable install; keep the shipped template and defaults unchanged.
