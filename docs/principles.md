# Engineering principles

Use the [shared shopping list](vision.md) to judge a proposed feature. What gets easier for the owner, and what will they have to maintain?

## Keep platform guarantees consistent

Core handles sign-in and sessions. Each app has its own subdomain. Its adapter runs the guard against the app's access rule and hands the viewer to the app. The provision step gives a database-backed app its own Postgres schema and a login role scoped to it.

A new stack must preserve those boundaries. Check that a guest outside Family cannot open the list, even by going straight to the app. Keep rules about individual items in the app. Core has no reason to know what a shopping item is.

## Make the default useful and the opt-out explicit

An app added without an access choice starts owner only. The owner can select roles or explicitly open it to anyone. Sharing a link should never silently widen access.

Give each new choice a working default. The example app defaults to TanStack Start, and the owner can choose another [supported stack](tour.md#the-apps) for each app. An owner who wants different starting files can override a stack's template in `robkit/templates/<stack>`. Keep the access checks intact whichever template they use.

## Leave the owner in control

The owner runs the host, manages access codes, backs up the data and reviews migrations before deploying updates. The app's tables, handlers, pages and tests belong to the install, and [package updates](adr/0008-packages-update-apps-are-owned.md) leave those app files alone. If an improvement needs edits to them, document the edits and how to check them. robkit still manages its lint policy in `tooling/eslint` and, in an install with a Go app, its Go module in `vendor/robkit/go`. `robkit upgrade` replaces those folders with the new version's, so an owner's edits there are lost.

Keep the manual path complete. A coding agent can help write a migration, but the next maintainer must be able to read it, run the checks and understand the result from the repository alone. If a proposed workflow requires a particular AI account or a previous conversation, put the missing instructions and tests in the repository first.
