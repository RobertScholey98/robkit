# 03 Make the agent adoption benchmark repeatable

**Status:** needs-triage

**Issue:** [#163](https://github.com/RobertScholey98/robkit/issues/163)

**Blocked by:** [#162](https://github.com/RobertScholey98/robkit/issues/162) for the product journeys

Make it possible to compare releases without teaching agents how to pass. Keep model runs explicitly opt-in and use deterministic assertions wherever possible.

## Acceptance criteria

- [ ] Specify independent tasks for private library, shared shopping list, public blog with owner editing, database-free API, custom branding and a context-free maintenance handoff.
- [ ] Provide an executable, offline scorer or validator, a versioned result format and fixture tests, including failed and blocked runs. Keep baseline agents blind to grading criteria.
- [ ] Record revision, environment, elapsed time, interventions, integration, usability and takeover outcome. Exclude secrets, private data and raw conversations. No provider calls on normal CI.
- [ ] Allow the evaluator to record unavailable Docker without inventing a version. Require an explicit environment block in that case, reject a contradictory pass and preserve independent failures. The shopping observation must unambiguously mean both shoppers see only milk checked.
- [ ] With no engine for runtime verification, a nominally successful runtime-dependent section must not count as a pass just because a different section is marked blocked. Include a regression case for the library and a mixed failure case. Distinguish evidence already observed from unavailable checks.
- [ ] Explain how to keep grading material out of the workspace, handle accidental exposure and assign owner-side access configuration consistently. Do not let the evaluator silently fix an omitted app rule or supply implementation hints.

## Comments

[Decisions for the #175 review](https://github.com/RobertScholey98/robkit/issues/163#issuecomment-8299117751), before starting #164:

- Keep version 1 while this is an unmerged draft with synthetic fixtures only. Freeze the asks, evidence codes and scoring rules before the first real attempt. Version later incompatible changes rather than reinterpreting old records.
- A session exposed to grading material or prior chat is not an uncoached baseline. Exclude it from the comparison, count the exclusion and repeat with a clean session. A diagnostic `prior-context` record can still demonstrate a failed takeover; it must not be counted as a valid blind attempt or a product failure.
- Separate takeover evidence from runtime behaviour. A fresh session by itself never proves takeover. A takeover pass requires an independently rerun regression test proving shared undo after reload. If the test needs an unavailable engine, mark that check `environment`. A verified self-contained regression test can stand on its own, but cannot turn missing live integration or usability evidence into a pass. With no engine the task cannot pass. Preserve failures already observed.

Keep these distinctions explicit in the guide and cover the handoff case in the focused checks. No additional model runs or format expansion are needed.

[Clarification of the blog and access checks](https://github.com/RobertScholey98/robkit/issues/163#issuecomment-8307484345):

Acceptance clarification for #175 before the first measured attempt: the blog asks for owner-only publishing and editing. The current instruction to check “a guest” can miss an app that denies Friends but lets Family write. In the evaluator guide, check Family alone, Friends alone and a signed-out visitor separately for both publish and edit. Keep the existing `write` code: `unchanged` requires all six denials and unchanged content. Any unauthorised success or mutation fails; an incomplete check with no observed failure is blocked. Retain the positive owner and public-read checks.

When the evaluator follows an explicit owner-side instruction to change access in admin, allow the documented [one-minute rule cache](https://github.com/RobertScholey98/robkit/blob/ac95e5de5908b0b9c69075f107e921d2aa52be61/packages/session/src/core-access.ts) to expire before judging the result. This avoids scoring stale access from the old rule. Keep the asks, schema and runtime unchanged. Check the two role-asymmetric examples and an incomplete observation against the guide and existing validator.

[Follow-up on real denials in the blog check](https://github.com/RobertScholey98/robkit/issues/163#issuecomment-8307694374):

Review follow-up for #175: make the blog check distinguish a real denial from an invalid attempt. The [session guide](https://github.com/RobertScholey98/robkit/blob/ac95e5de5908b0b9c69075f107e921d2aa52be61/packages/session/README.md) explains why signing in at the hub alone does not establish an app viewer and why a write from a different origin can be rejected before the app sees it.

In the disposable install, have the owner publish Oak and edit that same post to Ash first. Keep the existing post for the edit checks. Open the blog in each separate profile, allow normal sign-in navigation to finish, and use the blog page for the checks with the intended viewer and valid inputs. A missing post, an invalid request, or an unconfirmed viewer cannot establish a denial. If the check cannot be completed, block that observation unless a failure was already seen. Keep the six denials, unchanged content, restart and signed-out read checks. A missing feature is still a failure.

This is evaluator guidance and matching ticket only. No new evidence codes, schema, app, asks or runtime changes. Walk through the missing-target and unconfirmed-viewer cases alongside the complete and failed examples before freezing this protocol.
