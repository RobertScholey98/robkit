// @vitest-environment happy-dom
import { guest, owner } from "@robkit/hono/testing";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appAs, visitsInMemory } from "../test/app-as.ts";
import { appRouter } from "./router.tsx";

/** Answers the page's calls from `server`, from here on. */
function answerFrom(server: ReturnType<typeof appAs>) {
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
    Promise.resolve(server.request(input, init)),
  );
}

/** Answers the page's calls with a 500, from here on. */
function failEveryCall() {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(new Response("Broken.", { status: 500 })),
  );
}

/** Draws the app at `path`. */
function open(path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  render(<RouterProvider router={appRouter(history)} />);
}

beforeEach(() => {
  // Keep the console quiet. Some tests fail calls on purpose, and the page
  // and router log each failure.
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the home page", () => {
  it("shows the owner who they are and their visits, and records none", async () => {
    const visits = visitsInMemory();
    answerFrom(appAs(owner(), visits));
    open("/");

    expect(
      await screen.findByRole("heading", { name: "Signed in as the owner" }),
    ).toBeTruthy();
    expect(screen.getByTestId("viewer-id").textContent).toBe("owner-1");
    expect(screen.getByTestId("visits").textContent).toBe("Visits: 0");
    expect(visits.recorded).toEqual([]);
  });

  it("records a guest's visit when they press the button, and shows the new count", async () => {
    const visits = visitsInMemory();
    answerFrom(appAs(guest({ roles: ["family"] }), visits));
    open("/");
    expect(
      await screen.findByRole("heading", { name: "Signed in as a guest" }),
    ).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Visit again" }));

    expect(await screen.findByText("Visits: 1")).toBeTruthy();
    expect(visits.recorded.map(({ by }) => by)).toEqual(["code-1"]);
  });

  it("says so when it can't record a visit, and keeps the count", async () => {
    answerFrom(appAs(owner(), visitsInMemory()));
    open("/");
    const button = await screen.findByRole("button", { name: "Visit again" });
    failEveryCall();

    await userEvent.click(button);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Couldn't record your visit. Try again.",
    );
    expect(screen.getByTestId("visits").textContent).toBe("Visits: 0");
    expect(button.hasAttribute("disabled")).toBe(false);
  });
});

describe("the router", () => {
  it("opens the latest visits at their own address", async () => {
    const visits = visitsInMemory();
    await visits.record("owner-1");
    answerFrom(appAs(owner(), visits));
    open("/visits");

    expect(
      await screen.findByRole("heading", { name: "Your latest visits" }),
    ).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("goes from the home page to the latest visits and back", async () => {
    answerFrom(appAs(owner(), visitsInMemory()));
    open("/");

    await userEvent.click(
      await screen.findByRole("link", { name: "Your latest visits" }),
    );
    expect(await screen.findByText("None yet.")).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "Back" }));

    expect(await screen.findByText("Visits: 0")).toBeTruthy();
  });

  it("says when a page can't load, and loads it when asked to try again", async () => {
    failEveryCall();
    open("/");
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Couldn't load this page.",
    );
    answerFrom(appAs(owner(), visitsInMemory()));

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Visits: 0")).toBeTruthy();
  });

  it("says when no page has the address", async () => {
    open("/nowhere");

    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeTruthy();
  });
});
