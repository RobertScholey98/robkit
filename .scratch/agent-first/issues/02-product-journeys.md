# 02: Describe the owner, builder and guest journeys with acceptance checks

**Status:** needs-triage

**Blocked by:** [#161](https://github.com/RobertScholey98/robkit/issues/161)

**What to build:** Describe how to check setup, use, sharing and a later handoff. See [GitHub issue #162](https://github.com/RobertScholey98/robkit/issues/162).

## Acceptance criteria

- [ ] Document a fresh owner setup and a working first app with both manual and agent-assisted entry points.
- [ ] Cover a restricted guest, a shared list surviving reload, a custom UI, a service without app storage and a new maintainer continuing the work.
- [ ] For each journey give an observable check, responsibility boundary and current gap. Distinguish product targets from present behaviour.
- [ ] Account for the one-minute access-rule cache when checking newly changed permissions. For a storage-free app, show when to stop and restart dev so the generated migration never runs, and remove the migration call from production startup as well as the `migrate` script.
