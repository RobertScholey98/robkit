---
"create-robkit": patch
---

React SPA + Hono is a ready stack. `npm create robkit -- --stack react-spa` makes the example app on it, `robkit add --stack react-spa` adds one, and both wizards offer it. The app is a single-page React app on TanStack Router, and its calls to its Hono API are typed from the API's routes. `@robkit/hono` guards both the page and the API.
