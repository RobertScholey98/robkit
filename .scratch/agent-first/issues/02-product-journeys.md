# 02: Describe the owner, builder and guest journeys with acceptance checks

**Status:** needs-triage

**Blocked by:** [#161](https://github.com/RobertScholey98/robkit/issues/161)

**What to build:** Describe how to check setup, use, sharing and a later handoff. See [GitHub issue #162](https://github.com/RobertScholey98/robkit/issues/162).

## Acceptance criteria

- [ ] Document a fresh owner setup and a working first app with both manual and agent-assisted entry points.
- [ ] Cover a restricted guest, a shared list surviving reload, a custom UI, a service without app storage and a new maintainer continuing the work.
- [ ] For each journey give an observable check, responsibility boundary and current gap. Distinguish product targets from present behaviour.
- [ ] Account for the one-minute access-rule cache when checking newly changed permissions. For a storage-free app, show when to stop and restart dev so the generated migration never runs, and remove the migration call from production startup as well as the `migrate` script.

## Comments

- [Storage-free wiring](https://github.com/RobertScholey98/robkit/issues/162#issuecomment-8298979340): "Storage-free journey clarification for #173: the step that replaces the counter needs to cover both ends of its wiring. Remove the `visits` import and argument from `src/server.tsx` while keeping the guard, remove the `Visits` type and parameter from `src/routes.tsx` when replacing the counter, and update the test. The example should typecheck without `src/visits.ts`. This stays within the existing docs-only ticket, not a template change."
- [Two-viewer check](https://github.com/RobertScholey98/robkit/issues/162#issuecomment-8306984616): "Also clarify the two-viewer check in the journeys: keep an unfinished hosted app owner-only. While building, test with separate synthetic viewers or local profiles in the disposable development install; only grant Family access on the hosted install when ready. This supplies the worked check for the shorter statement in #171, without adding a new flow or changing runtime behaviour."
- [Final walkthrough](https://github.com/RobertScholey98/robkit/issues/162#issuecomment-8307619048): "Final walkthrough check on `acb9fa85`: steps 7–8 put the reader in `apps/portions`. Step 9 must explicitly return to the install root to restart the development runner. The app directory starts Vite instead of Robkit. In step 5 make the test helper call `routes()` without the obsolete argument, not just change the signature of `appAs`. Documentation only; keep templates unchanged."
