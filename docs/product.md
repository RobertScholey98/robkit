# Product journeys

An owner wants a shopping list for the family. The builder can be the owner or someone helping them. The first three checks work with a fresh install. The remaining checks describe apps and features for the builder to implement.

## Claim a fresh install

Follow the [Quickstart](../README.md#quickstart) from a clone. Run the linked install steps yourself, or ask a coding agent to make the linked install and start `pnpm dev`. Open the hub yourself and choose the owner's credentials in the browser.

**Check** that you can open admin, sign out and sign back in as the owner. Core records the owner. You still need Docker and a local checkout for this route. The packages await their first npm release.

## Start the first app

Leave the runner up. In another terminal in the install, run `pnpm robkit add shopping --stack react-hono`. Or ask an agent to add that app with the same command, keep it owner only and show you the files it wrote.

**Check** the printed address as the owner. Press **Visit again** once and reload. The count should rise by one and stay there. The runner provisions the schema and starts the app. The [template](../packages/create-robkit/templates/stacks/react-hono/src/routes.tsx) counts visits per viewer. The builder still has to write the list.

## Restrict shopping to Family

Do this on the local install that `pnpm dev` runs. In admin, set shopping's access rule to Family. Make one access code with Family and another with Friends alone. Sign in at the hub in separate browser profiles. An app [keeps its access rule for a minute](../packages/session/src/core-access.ts), so allow up to one minute after you save a change before you check the app.

**Check** that the Family guest can open shopping from the launcher. The Friends guest should see no shopping tile and get a 404 at the same app address. The owner chooses the rule and the guard enforces it. The rule covers the whole app. If only the owner may clear the list, the builder must check the viewer in the clear handler.

## Share one saved list

Read the install's README and `apps/shopping/AGENTS.md`, or give both to an agent. Replace the counter with an items table, a migration and handlers that share one list across viewers. The builder owns those edits. The owner reviews the migration before applying it.

Test the handlers first with two made-up viewers, `owner()` and `guest({ roles: ["family"] })` from `@robkit/hono/testing`. Give `routes` the same stand-in store for both, so the test shows that one viewer sees what the other added.

**Check** on the local install, in the browser profiles you made for the Family check, by adding milk as the owner. Reload as the Family guest, tick off milk and reload both pages. Both should show one checked item. Today's counter keeps separate totals, so it cannot prove that two people see the same data.

If shopping is already on a host, keep it owner only there until this check passes locally. Then deploy the list and select Family in the hosted install's admin. That install has its own rules and access codes, so the local ones don't carry over.

## Change the page for a phone

A shopper wants to tick off an item with one thumb. Use the [shared UI kit](tour.md#the-shared-packages) to make the whole label toggle the checkbox. The template supplies a card and a button. The builder owns the layout and keeps the guard in place.

**Check** on a narrow screen that tapping the label once ticks the item once. Reload to confirm the change and repeat the Friends guest check.

## Calculate portions without app storage

The family also wants a recipe calculator. The React + Hono template includes a database-backed counter, and a running `pnpm dev` migrates an app as soon as you add it. The builder removes the database code before the app first starts:

1. Stop `pnpm dev`, then run `pnpm robkit add portions --stack react-hono`.
2. In the app's `package.json`, delete the `migrate` and `db:generate` scripts and change `start` to `node dist/serve.js`. The template's `start` calls `migrate` first, so the app can't start in production if you delete only the script.
3. In `src/server.tsx`, delete the `visits` import and call `routes()` with no argument. Keep `app.use(guarded())` above that call. It enforces the access rule.
4. In `src/routes.tsx`, delete the `Visits` import and the `visits` parameter of `routes`. Replace the `/visits` route, and the count that `Page` takes and shows, with the calculation.
5. In `src/routes.test.tsx`, delete the `Visits` import, `visitsInMemory` and the `visits` parameter of `appAs`. Inside `appAs`, call `routes()` with no argument. Replace the counter tests with a test of the calculation. Keep `guardedAs(viewer)`, which stands in for the guard in a test.
6. Delete `src/database.ts`, `src/schema.ts`, `src/visits.ts`, `drizzle.config.ts` and the `drizzle` folder.
7. In `apps/portions`, run `pnpm remove @robkit/drizzle drizzle-orm postgres drizzle-kit`.
8. In the same folder, run `pnpm typecheck` and `pnpm test`. An error that names `visits` means some of the counter is left.
9. Go back to the install's root folder and start `pnpm dev` again. In `apps/portions`, the same command runs Vite without the runner.

The [runner](../packages/dev/src/provision.ts) skips provisioning for apps without a `migrate` script. Core still needs Postgres for sign-in. The owner then selects Family in admin and allows up to one minute for the change to reach the app.

**Check** that doubling 150 g returns 300 g, the Friends guest cannot open the calculator and the provision step creates no schema or login role for it.

## Hand the list to a new maintainer

Give a new maintainer or a different agent the install repository and a request to undo a tick. Leave out the original chat. The stack notes explain the adapter but say nothing about shopping. The original builder must document guest permissions and the test command in the app README.

**Check** that the maintainer can reproduce a tick, add undo and show a passing test in which both shoppers see milk unchecked after reload. The owner reviews the change and decides when to put it on the host.
