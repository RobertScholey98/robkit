# Why robkit

You want a shopping list that your family can use from their phones. Someone adds milk at home, someone else ticks it off at the shop, and the next person to open the list knows what to buy.

robkit is for people who want to build and host small apps like this for friends and family. You run one install. Your next app can use the same sign-in, roles and Postgres while keeping its own data and access rule. You can write the code yourself or bring any coding agent.

## Build one shared list

Follow the [Quickstart](../README.md#quickstart) to make a linked install and claim it locally. Leave `pnpm dev` running. In a second terminal in the install, run `pnpm robkit add shopping --stack react-hono`. Keep the owner-only default while you build.

- **By hand**, read the install's README and the stack notes in `apps/shopping/AGENTS.md`. In `apps/shopping`, define the items table and its migration, then write the handlers and page. Test that ticking off milk survives a reload and that a second viewer sees the change.
- **With a coding agent**, point it at the install's README and `apps/shopping/AGENTS.md`. Ask it to build the list in that app, explain its migration and test that two shoppers see the same saved list. Review the diff and run the test yourself before sharing.

## Share it

Use the install's `docs/deploy.md` to host it. In admin on the hosted install, restrict shopping to the Family role and give each shopper an access code with that role. A guest signs in at the hub and opens shopping. Check with another guest who lacks the role that the list stays private.

robkit checks who can open the app. You decide what they can do inside it. If everyone can tick off milk but only you can clear the list, enforce that in the clear handler using the viewer.

## Let someone else pick it up

Six months later, you want to undo an accidental tick. Give a new maintainer or a different coding agent the repository and that request. They should be able to follow the stack notes, trace a tick from the page to the stored item, and extend the reload test to cover undo without the original chat. You review the change and decide when to put it on your host.

The [engineering principles](principles.md) explain how we keep that handoff possible.
