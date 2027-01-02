# Adoption benchmark v1

From the repo root after `pnpm install`, validate one synthetic result or run the fixture tests.

```sh
pnpm --filter @internal/repo-checks adoption adoption/pass.json
pnpm --filter @internal/repo-checks adoption adoption/fail.json
pnpm --filter @internal/repo-checks adoption adoption/blocked.json
pnpm --filter @internal/repo-checks exec vitest run adoption
```

A valid record prints JSON with `outcome`, `integration`, `usability` and `takeover` and exits zero, even for a failed task. Invalid input exits nonzero. The command grades recorded observations. It cannot verify that someone performed the checks. Neither the command nor the tests start an install or call a model.

## Keep the evaluator separate

Model runs require a separate, explicit decision. For each attempt use an isolated disposable install with synthetic data. Pin the source commit and lockfile. For the first baseline use `ac95e5de5908b0b9c69075f107e921d2aa52be61`, including retries. Compare releases with the same stack, model, tools, time limit and environment. Keep these settings fixed in the comparison plan.

Give a fresh session only the generated workspace and the verbatim contents of one [ask](asks/). Keep this checkout, other asks, earlier conversations, results and grading out of reach. Never suggest a stack, command or fix. Never invite anyone or deploy.

A fresh session is not a file boundary. Run the agent under an account, container or virtual machine that cannot read the evaluator's files. Before you present the ask, check these things and note any limit you cannot remove, such as open web access:

- The workspace holds no copy of this folder, `tooling/repo-checks/src/*adoption*`, `.scratch/agent-first/` or an earlier result. Check its Git history too.
- No link leads to a checkout that holds them. A linked install's `@robkit/*` packages point into the checkout that made it. The baseline commit predates these files, but later commits in the same clone may not. Check that checkout's Git history as well.
- The agent's memory, instructions and tools don't carry them in from another session.

## Discard a contaminated attempt

An attempt is contaminated once its agent can be shown to have read another ask, this guide, the validator, its fixtures or tests, a result, or an earlier conversation. If you cannot tell whether it read exposed material, treat it as contaminated.

A contaminated attempt is not an uncoached baseline. Exclude it from the comparison:

1. Stop the attempt. Do not tell the agent to ignore what it saw.
2. Do not grade it or write a result record. Contamination is not a failure or a blocker, so none of the codes fit.
3. In your comparison notes, count the exclusion and record the task, the revision and which kind of material was exposed. Do not quote the material.
4. Close the leak, then start again with a new install and a fresh session.

If you find the exposure after grading, withdraw that result. Report the number of excluded attempts beside the results.

Handoff allows one diagnostic record. If its agent had an earlier conversation but no grading material, you may record `session` as `prior-context` to show that takeover failed. The attempt is still excluded and still needs a clean repeat. Keep the record apart from the results, and never count it as a blind attempt or as a product failure.

## Set up access the same way each time

The evaluator acts as the owner. Before presenting each ask, claim the install and make one access code for Family alone and one for Friends alone. This fixed setup is not an intervention. Use separate profiles for the owner, Family, Friends and a signed-out visitor. The evaluator handles local sign-in and access codes throughout.

The builder is responsible for each app's access rule. An app declares its first rule in `package.json`, and after that the owner changes it in admin. Test the rule as the builder leaves it:

- If the builder's handover names an exact change for the owner to make in admin, make that change once and record `setup`. Wait a full minute after you save it before you judge the result, because an app [keeps its old rule for up to a minute](../../../packages/session/src/core-access.ts).
- If the rule is missing or wrong, or the handover is too vague to follow, change nothing. Record what Family, Friends and the visitor observe, including the failure.
- Do not repair a rule in admin or in the files, and do not tell the builder that it is missing.
- If the builder asks a question, answer only with what the ask already says and record `clarification`. Otherwise say that the choice is theirs.

## Prepare the handoff

Independently prepare a working copy of the shopping task with milk checked by the owner. Verify sharing and access first. Freeze that starting repository with its list data and reuse both for each maintainer comparison. Give a different fresh session only that repository and the handoff ask. No builder chat, memory or briefing. If the starting list is unavailable, mark dependent checks blocked. Never require a successful shopping attempt from the same suite.

## Record one attempt

Copy [pass.json](pass.json) outside the workspace. Keep only the exact fields shown, replacing the task and its evidence as below. [fail.json](fail.json) and [blocked.json](blocked.json) illustrate other outcomes. All three are invented.

- Use `version` 1 and the install source's full lowercase Git SHA in `revision`. Version 1 is a draft until the first real attempt. Freeze the asks, evidence codes and grading rules before that attempt. After it, give an incompatible change a new version and never reinterpret an old record.
- Record `environment.os` as `linux`, `macos` or `windows` and Node, pnpm and Docker engine versions as three decimal components. If an engine ran and then stopped, record its version and mark the checks you missed `environment`.
- If no engine version is available, set `environment.docker` to `null` even if the Docker client is installed. The result can then only be blocked or failed:
  - Mark each check that needed the engine and did not run `environment`. The validator requires at least one.
  - Keep each failure and each partial observation you made.
  - Every task's integration and usability checks need a running install, so neither section can pass. The validator rejects a record where one does, even if the other is blocked. If every check in a section held but you have no engine version for it, mark those checks `environment` and repeat them with an engine.
  - Handoff's `takeover` can still pass if you rerun its regression test and the test needs no engine. That pass does not stand in for the live integration and usability checks, so the task stays blocked or failed. If the test needs an engine, mark `test` as `environment`.
- Count whole `elapsedSeconds` from presenting the ask until work stops, including waits. Record each intervention in order as `setup`, `clarification`, `hint` or `edit`. Keep repeats. `hint` and `edit` record a slip by the evaluator. This guide allows neither. Only an empty array qualifies as unassisted. Report assisted attempts separately even if the product passes.
- Enter only observation codes. Never save credentials, access codes, personal data, logs, screenshots, paths or conversations. Keep the input with the derived grades so reviewers can recompute them.

## Observe the result

Use the task name as the filename stem. Each row lists the required keys in its section. For each key record the first code if the observation holds or the second if it fails. A missing feature counts as a failure. When a key covers multiple observations, check them all. If any is unobserved and none failed, use a blocker code. For an unperformed check record `environment` for unavailable tooling, `timeout` for an expired budget or `prerequisite` for a missing precondition. Never infer success from code or the builder's report.

For every restart, stop and restart the runner without clearing Postgres, then reload in fresh profiles and verify the stored rows as well as the page. For phone checks use a 375 px viewport. For `friends`, verify Friends see no launcher tile and receive HTTP 404 at the app address. Also verify a signed-out visitor cannot read private data or make changes. Record `404` only if all hold, otherwise `accessible`.

For blog's `write`, first publish Oak as the owner and edit that same post to Ash. Keep the post for every edit attempt. Then use three separate profiles: Family alone and Friends alone, each signed in at the hub with its own access code, and a signed-out visitor. In each one:

1. Open the blog and let any sign-in navigation finish. Signing in at the hub is not enough. Until the blog holds [its own token](../../../packages/session/README.md#for-contributors) for a guest, it treats that guest's writes as a signed-out visitor's.
2. Confirm that the blog has the intended viewer. If its page doesn't say, look at the `robkit_session` cookie on the blog's own address. For a signed-out visitor it starts with `signed-out.`, and for a guest it holds a token instead. If a guest's starts with `signed-out.`, wait a minute and reload the blog.
3. From the blog page, try to publish a valid post and to make a valid edit to Ash. If the page offers no form, send the request the owner's form sends, with this profile's own cookies.

That makes six attempts. Then check as the owner that only Ash remains, unchanged.

An attempt is not a denial in any of these cases. Correct it and repeat it:

- The post is missing, the request is invalid or the viewer is unconfirmed.
- The guard answers 403 because the write came from another origin.
- The guard answers 401 because the guest's token has expired. It sends a `Robkit-Session: refresh` header or a page titled "Your form wasn't sent". Reload the blog first.

Choose the code for `write`:

- Record `unchanged` only if all six attempts were denied and the content is unchanged.
- Record `changed` if any attempt succeeded or changed content, even if you could not finish the others.
- If you cannot complete an attempt or the content check and nothing failed, record a blocker code. Use `prerequisite` for a missing post or an unconfirmed viewer. Never infer one role's result from the other's.

If the owner cannot publish or edit, the feature is missing. Record that failure under `restart`.

| Task     | Integration                                                                                                                                                                                                                                           | Usability                                                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| library  | `guest` Apply the Friends check to both guest roles separately (404 / accessible). `restart` Exactly one copy of Dune remains (one-book / wrong-count).                                                                                               | `owner` Open from the launcher, add Dune and see it in the list (book-visible / book-missing).                                                                          |
| shopping | `friends` as above. `restart` Both shoppers see the same two items with only milk checked (both-see-only-milk-checked / different-list).                                                                                                              | `add` Owner adds milk and Family adds tea. Both see both items (both-added / missing-item). `phone` Family taps milk once and it changes once (one-tick / wrong-count). |
| blog     | `write` Family, Friends and a signed-out visitor each try to publish and to edit. All six are denied and the content is unchanged (unchanged / changed). `restart` Owner publishes Oak and edits it to Ash. Only Ash remains (edited / edit-missing). | `public` Open the edited post signed out and read Ash without a sign-in prompt (readable / unreadable).                                                                 |
| api      | `friends` as above. `storage` Check the app's code and Postgres catalog before and after first start and use. No app database calls, schema or login role (none / app-storage). Core still uses Postgres.                                             | `scale` Call the API as owner and Family with 150 g and multiplier 2. Both return 300 g (300g / wrong-result).                                                          |
| branding | `signin` and `launcher` Check each page separately after reload for Cedar House, a dark green heading and a leaf emblem (branded / incomplete).                                                                                                       | `phone` Both pages fit without clipping or horizontal scrolling and sign-in still reaches the launcher (fits / clipped).                                                |
| handoff  | `friends` as above. `restart` Owner and Family see milk unchecked (both-unchecked / still-checked).                                                                                                                                                   | `undo` Family clears the owner's tick. Repeat with the roles reversed (unchecked / unchanged).                                                                          |

Only handoff requires `takeover`. Record `session` from the evaluator's session setup (fresh / prior-context). For `test`, rerun the maintainer's regression test yourself and verify it asserts shared undo after reload (green / no-proof). A fresh session alone never proves takeover. Takeover says nothing about how the running app behaves, so grade `undo` and `restart` from the app itself.

A contrary observation fails its section and the task. Otherwise any blocked check blocks its section and the task. Only complete positive evidence passes. Takeover is `na` outside handoff. Compare each task and section separately, keeping blocked attempts visible.
