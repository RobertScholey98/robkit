import { guest, nobody, owner } from "@robkit/hono/testing";
import { describe, expect, it } from "vitest";
import { appAs, visitsInMemory } from "./test/app-as.ts";

const recorded = (by: string, at: string) => ({ by, at: new Date(at) });

describe("the API", () => {
  it("says who is asking and counts their visits, and records none", async () => {
    const visits = visitsInMemory();
    visits.recorded.push(recorded("owner-1", "2026-12-01T09:00:00Z"));

    const asOwner = await appAs(owner(), visits).request("/api/me");
    const asNobody = await appAs(nobody(), visits).request("/api/me");

    expect(await asOwner.json()).toEqual({
      kind: "owner",
      viewerId: "owner-1",
      visits: 1,
    });
    expect(await asNobody.json()).toEqual({
      kind: "nobody",
      viewerId: "nobody",
      visits: 0,
    });
    expect(visits.recorded).toHaveLength(1);
  });

  it("records a visit by whoever posts, and answers how many that makes", async () => {
    const visits = visitsInMemory();
    const app = appAs(guest({ roles: ["family"] }), visits);

    const posted = await app.request("/api/visits", { method: "POST" });

    expect([posted.status, await posted.json()]).toEqual([200, { visits: 1 }]);
    expect(visits.recorded.map(({ by }) => by)).toEqual(["code-1"]);
  });

  it("lists a viewer's own visits, latest first", async () => {
    const visits = visitsInMemory();
    visits.recorded.push(
      recorded("owner-1", "2026-12-01T09:00:00Z"),
      recorded("code-1", "2026-12-02T09:00:00Z"),
      recorded("owner-1", "2026-12-03T09:00:00Z"),
    );

    const listed = await appAs(owner(), visits).request("/api/visits");

    expect(await listed.json()).toEqual({
      latest: ["2026-12-03T09:00:00.000Z", "2026-12-01T09:00:00.000Z"],
    });
  });
});
