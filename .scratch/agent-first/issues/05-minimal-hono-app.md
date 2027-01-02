# 05. Document and exercise the smallest supported app integration

**Status:** needs-triage

[GitHub issue #165](https://github.com/RobertScholey98/robkit/issues/165)

Show how to add a Hono app by hand. Explain how the runner finds and starts it and which features it can leave out.

## Acceptance criteria

- [ ] From a clean install run a minimal Hono endpoint with the existing adapter, no frontend, build script or app database. Confirm routing, viewer and catalog registration.
- [ ] Test that no app schema or database URL is requested. Compare an app with migrations enabled and distinguish dev, image and deploy requirements.
- [ ] Provide a runnable guide sourced from a tested example, clearly describing workspace requirements and support limits. Do not add a new stack or change install defaults.
