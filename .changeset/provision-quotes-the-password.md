---
"@robkit/provision": patch
---

A password with a quote in it no longer breaks the statement that `provisionDatabase` runs, as a superuser, to make or change a role. The statement contains only the password's SCRAM-SHA-256 verifier, never the password. robkit's own callers pass hex, so no install was affected.
