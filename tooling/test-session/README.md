# @internal/test-session

Test helpers for anything that checks a session: builders for branded values, a signing key shaped like core's, and a fake core on a loopback port. The session's, adapters', core's, dev's and create-robkit's tests use it, among others. It is private and never published.

It needs no Docker, so its own tests run in `pnpm check`.

## Builders

A test builds a branded value the way the code does, through its reader. `robkit/no-brand-cast` fails a cast to one, tests included. Each builder throws the reader's problem if the value isn't valid.

| Builder             | Builds                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `slug(name)`        | A `Slug`, through `readSlug`                                                                                         |
| `aDomain(name?)`    | A `Domain`, `robkit.localhost` unless named, through `readDomain`                                                    |
| `aCoreOrigin(url?)` | A `CoreOrigin`, `http://core.robkit.localhost:3000` unless named, through `readCoreUrl`                              |
| `aCodeId(id?)`      | A `CodeId`, `code-1` unless named, through `readCodeId`                                                              |
| `aRoleId(id)`       | A `RoleId`, through `readRoleId`                                                                                     |
| `aViewer(options)`  | A `Viewer` as the guard hands one to an app: `{ kind: "owner" }`, `{ kind: "guest", roles }` or `{ kind: "nobody" }` |

## Tokens and cookies

| Export                             | What it is                                                                                               |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `signingKey()`                     | A new Ed25519 key pair standing in for core's. `token(options)` signs a session token shaped like core's |
| `owner`, `guest(roles?)`, `Holder` | Whose session a token is for                                                                             |
| `app`                              | `example`, the app a test guards unless it names another                                                 |
| `sessionCookieOn(origin)`          | The session cookie's name on the install at `origin`: `__Host-` over https, plain over http              |
| `signedOutCookie(origin)`          | The app's cookie there saying core said just now that nobody is signed in                                |

`token({ ageSeconds, holder, audience })` signs for the owner and the `example` app, issued now, unless told otherwise. `audience: "core"` gives core's own token, which carries the session's id, and `audience: null` gives one with no audience, as an older robkit issued.

The cookie's name, the token's lifetime and the session callback's path are written out here, not imported from `@robkit/session`, because session's own tests use this package. If session changes one, its guard tests fail.

## The fake core

`fakeCore()` starts core on a loopback port, as an app's guard sees it: it serves its JWKS at `/.well-known/jwks.json` and each app's access rule at `/apps/<slug>/access`. Call it inside a test; it stops when the test finishes.

| Field                    | What it is                                                                    |
| ------------------------ | ----------------------------------------------------------------------------- |
| `origin`                 | Core's origin, `http://core.robkit.localhost:<port>`, as a `CoreOrigin`       |
| `hub`                    | The hub's origin beside it                                                    |
| `page`                   | A page on the `example` app beside core, as the dev proxy puts every app      |
| `key`                    | The `SigningKey` core signs with                                              |
| `cookieFor(case, slug?)` | The cookie header a conformance case's visitor sends                          |
| `rules`                  | Each app's rule, by slug. Set one before the request; an unknown app gets 404 |
| `status`                 | Set to fail every request with that status, such as 503                       |
| `fetched`                | Each request core got, as `<host> <path>`                                     |

## The conformance answer

Every adapter must answer each case in `@robkit/guard/conformance` the same way. `conformanceAnswer(case, page, core)` is that answer: a status, a location (`refreshLocation(page, core)` matches a refresh's, whose state is random) and the viewer the app's handlers get. `stateIn(location)` reads a refresh's state, and `callbackFor(next, { state, token })` is where core sends the browser back.

## The request cases

`request-cases.json` holds the cases every port of the request guard must pass, which Go's tests read too. Each kind has its list and the helpers that turn a row into a request and the answer to expect:

| Cases              | Helpers                                            | What they cover                                                   |
| ------------------ | -------------------------------------------------- | ----------------------------------------------------------------- |
| `addressCases`     | `addressCookie`, `addressAnswer`                   | Where the guard sends the browser, whatever headers a proxy sends |
| `cookieCases`      | `cookieRequest`, `cookieAnswer`                    | Which cookie it reads                                             |
| `coreAddressCases` | none                                               | Which addresses of core each port's reader accepts                |
| `writeCases`       | `writeRequest`, `writeAnswer`                      | Which requests from another origin it refuses                     |
| `formPostCases`    | `formPostRequest`, `formPostAnswer`, `linksIn`     | Where its page for a form it didn't take links back to            |
| `headerCases`      | `headerRequest`, `headerAnswer`, `answerHeadersOf` | Who may frame an answer, and how the browser reads it             |

## Servers and runs

| Export                                 | What it is                                                                                                       |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `builtApp(files)`                      | A new folder holding each file at its path, such as `dist/assets/page.css`, removed with the test                |
| `serving(...)`, `answerAt(...)`        | Starts an app's `serve` on a free port, and what it answers at a path sent as written                            |
| `printedOnExit(start)`                 | What `start` printed on standard error as it exited 1, as a server does for a setting that won't do              |
| `testRuns`, `productionRun`, `stubRun` | Each way `NODE_ENV` and `VITEST` say a process is a test run, so a test proves `guarded()` checks in all of them |

## Example

The Hono adapter's conformance test, cut down. Each case's visitor loads a page, and the adapter must answer as `conformanceAnswer` says:

```ts
import { guarded, type GuardedEnv } from "@robkit/hono";
import { conformanceCases } from "@robkit/guard/conformance";
import { conformanceAnswer, fakeCore, slug } from "@internal/test-session";
import { Hono } from "hono";
import { expect, it } from "vitest";

it.each(conformanceCases)("$name", async (asking) => {
  const core = await fakeCore();
  const app = new Hono<GuardedEnv>()
    .use(
      guarded({ app: slug("example"), access: asking.rule, core: core.origin }),
    )
    .get("*", (c) => c.json(c.var.viewer));

  const res = await app.request(core.page, {
    headers: {
      "sec-fetch-mode": "navigate",
      ...(await core.cookieFor(asking)),
    },
  });

  expect({
    status: res.status,
    location: res.headers.get("location"),
    viewer: res.status === 200 ? await res.json() : undefined,
  }).toEqual(conformanceAnswer(asking, core.page, core));
});
```

`packages/hono/src/guarded.test.ts` holds the whole test.
