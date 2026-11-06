---
"create-robkit": patch
---

`robkit deploy` reads each of Coolify's answers with a reader. An answer it can't read, such as a list of servers that isn't a list, stops the deploy with a line saying what to check, rather than reading as empty. A deployment's status answer without a status counts as an answer it couldn't read, so three in a row end the wait rather than polling to the deadline.
