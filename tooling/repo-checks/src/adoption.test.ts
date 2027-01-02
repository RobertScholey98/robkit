import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isProblem, isRecord } from "@robkit/input";
import { expect, it } from "vitest";
import { readAdoption } from "./adoption.ts";

const pass: unknown = JSON.parse(
  readFileSync(join(import.meta.dirname, "../adoption/pass.json"), "utf8"),
);

if (!isRecord(pass)) throw new Error("Invalid fixture");
it("grades the private library from the observations", () => {
  expect(readAdoption(pass)).toEqual({
    outcome: "pass",
    integration: "pass",
    usability: "pass",
    takeover: "na",
  });
});
it("rejects missing restart evidence", () => {
  expect(readAdoption({ ...pass, integration: { guest: "404" } })).toEqual(
    expect.objectContaining({ error: "Check integration evidence." }),
  );
});
it("requires a fresh handoff even if the change works", () => {
  expect(
    readAdoption({
      ...pass,
      task: "handoff",
      integration: { friends: "404", restart: "both-unchecked" },
      usability: { undo: "unchecked" },
      takeover: { session: "prior-context", test: "green" },
    }),
  ).toMatchObject({ outcome: "fail", takeover: "fail" });
});

it.each([
  {
    task: "shopping",
    integration: { friends: "404", restart: "both-see-only-milk-checked" },
    usability: { phone: "one-tick", add: "both-added" },
  },
  {
    task: "api",
    integration: { friends: "404", storage: "none" },
    usability: { scale: "300g" },
  },
  {
    task: "branding",
    integration: { signin: "branded", launcher: "branded" },
    usability: { phone: "fits" },
  },
  {
    task: "blog",
    integration: { write: "unchanged", restart: "edited" },
    usability: { public: "readable" },
  },
  {
    task: "handoff",
    integration: { friends: "404", restart: "both-unchecked" },
    usability: { undo: "unchecked" },
    takeover: { session: "fresh", test: "green" },
  },
])("requires every observation for $task", (details) => {
  const record = { ...pass, ...details };
  expect(readAdoption(record)).toMatchObject({ outcome: "pass" });
  for (const [axis, checks] of Object.entries<unknown>(details)) {
    if (!isRecord(checks)) continue;
    for (const key of Object.keys(checks)) {
      const incomplete = { ...checks, [key]: "" };
      expect(isProblem(readAdoption({ ...record, [axis]: incomplete }))).toBe(
        true,
      );
    }
  }
});

const tools = { os: "linux", node: "24.0.0", pnpm: "11.0.0" };
const offline = { ...pass, environment: { ...tools, docker: null } };

it("records an unavailable Docker engine with an environment block", () => {
  expect(
    readAdoption({ ...offline, usability: { owner: "environment" } }),
  ).toMatchObject({ outcome: "blocked", usability: "blocked" });
});

it("keeps a proven failure when Docker blocks another check", () => {
  expect(
    readAdoption({
      ...offline,
      integration: { guest: "accessible", restart: "environment" },
    }),
  ).toMatchObject({ outcome: "fail", integration: "fail" });
});

it("rejects a pass or unrelated blocker without Docker", () => {
  for (const owner of [
    "book-visible",
    "timeout",
    "prerequisite",
    "book-missing",
  ]) {
    expect(isProblem(readAdoption({ ...offline, usability: { owner } }))).toBe(
      true,
    );
  }
});

it("requires the Docker field and a valid version when present", () => {
  for (const environment of [
    tools,
    ...["", "28", "28.0", false, 28].map((docker) => ({ ...tools, docker })),
  ]) {
    expect(
      isProblem(
        readAdoption({
          ...pass,
          environment,
          usability: { owner: "environment" },
        }),
      ),
    ).toBe(true);
  }
});

it("blocks a run with just one unobserved check", () => {
  expect(
    readAdoption({ ...pass, usability: { owner: "environment" } }),
  ).toEqual({
    outcome: "blocked",
    integration: "pass",
    usability: "blocked",
    takeover: "na",
  });
});

it("preserves a failure alongside a blocked check", () => {
  expect(
    readAdoption({
      ...pass,
      integration: { guest: "accessible", restart: "timeout" },
      usability: { owner: "environment" },
    }),
  ).toEqual({
    integration: "fail",
    usability: "blocked",
    takeover: "na",
    outcome: "fail",
  });
});

it("rejects unknown fields, unrecognised evidence and malformed metadata", () => {
  for (const change of [
    { version: 2 },
    { takeover: {} },
    {
      task: "handoff",
      integration: { friends: "404", restart: "both-unchecked" },
      usability: { undo: "unchecked" },
    },
    { task: "constructor" },
    { task: 1 },
    { revision: "main" },
    { elapsedSeconds: -1 },
    { elapsedSeconds: 1.2 },
    { elapsedSeconds: "1" },
    { interventions: ["free text"] },
    { interventions: null },
    { environment: {} },
    {
      environment: { os: "linux", node: "x", pnpm: "11.0.0", docker: "28.0.0" },
    },
    { notes: "extra" },
    { outcome: "pass" },
    { usability: { owner: "pass" } },
    { integration: { guest: "404", restart: "one-book", notes: "extra" } },
  ]) {
    expect(isProblem(readAdoption({ ...pass, ...change }))).toBe(true);
  }
  expect(isProblem(readAdoption(null))).toBe(true);
});
