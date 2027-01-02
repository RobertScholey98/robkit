# 03 Make the agent adoption benchmark repeatable

**Status:** needs-triage

**Issue:** [#163](https://github.com/RobertScholey98/robkit/issues/163)

**Blocked by:** [#162](https://github.com/RobertScholey98/robkit/issues/162) for the product journeys

Compare releases with the same requests and observable checks. Keep model runs opt-in.

## Acceptance criteria

- [ ] Specify independent tasks for a private library, shared shopping list, public blog with owner editing, database-free API, custom branding and a context-free maintenance handoff.
- [ ] Provide an executable offline validator, a versioned result format and fixture tests including failed and blocked runs. Keep baseline agents blind to grading criteria.
- [ ] Record revision, environment, elapsed time, interventions, integration, usability and takeover outcome. Exclude secrets, private data and raw conversations. Make no provider calls in normal CI.
