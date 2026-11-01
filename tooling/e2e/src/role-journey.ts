import { chromium, type Browser, type Page } from "playwright";
import type { Answer } from "./guest-journey.ts";
import type { JourneyOptions } from "./owner-journey.ts";

/** What a guest holding Family saw as the owner gated the example app. */
export interface RoleJourney {
  /** The apps the hub listed once the example app was gated to Family. */
  launcherGatedToFamily: string[];
  /** Where the launcher's link took the guest, and the page's heading. */
  openedAt: string;
  heading: string | null;
  /** The apps the hub listed once the owner gated it to Friends instead. */
  launcherGatedToFriends: string[];
  /** How the example app then answered the guest. */
  example: Answer;
}

/** An app keeps its rule this long, so a change in admin waits this out. */
const ruleCacheMs = 60_000;

async function freshPage(browser: Browser): Promise<Page> {
  return (await browser.newContext()).newPage();
}

async function launcherApps(page: Page, hub: string): Promise<string[]> {
  await page.goto(hub);
  // The launcher shows its loading line in the same render as Sign out.
  await page.getByRole("button", { name: "Sign out" }).waitFor();
  await page.getByText("Loading apps…").waitFor({ state: "detached" });
  return page.getByRole("main").getByRole("link").allTextContents();
}

/** Opens `url` until it answers `status`, as an app's cached rule expires. */
async function openUntil(
  page: Page,
  url: string,
  status: number,
): Promise<Answer> {
  const deadline = Date.now() + ruleCacheMs + 15_000;
  for (;;) {
    const res = await page.goto(url);
    if (res?.status() === status || Date.now() > deadline) {
      return { status: res?.status(), body: await res?.text() };
    }
    await page.waitForTimeout(2_000);
  }
}

/** The owner sets the example app's rule in admin. */
async function gateExample(owner: Page, role: string): Promise<void> {
  const example = owner.getByRole("listitem", { name: "example", exact: true });
  await example.getByLabel("Guests with a role").check();
  for (const box of await example.getByRole("checkbox").all()) {
    await box.uncheck();
  }
  await example.getByLabel(role, { exact: true }).check();
  await example.getByRole("button", { name: "Save access" }).click();
  await example.getByRole("status").waitFor();
}

/**
 * The owner mints a code for Sam and gives it Family, then gates the
 * example app to Family. Sam's launcher lists the app, and its link opens
 * it. The owner gates the app to Friends instead, and Sam's launcher drops
 * it and the app answers Sam with the 404.
 */
export async function roleJourney({
  devPort,
  username,
  password,
}: JourneyOptions): Promise<RoleJourney> {
  const at = (slug: string, path = "/") =>
    `http://${slug}.robkit.localhost:${String(devPort)}${path}`;
  const browser = await chromium.launch();
  try {
    const owner = await freshPage(browser);
    await owner.goto(at("admin"));
    await owner.getByRole("button", { name: "I'm the owner" }).click();
    await owner.getByLabel("Username").fill(username);
    await owner.getByLabel("Password").fill(password);
    await owner.getByRole("button", { name: "Sign in" }).click();
    await owner.waitForURL(at("admin"));
    await owner.getByLabel("Guest's name").fill("Sam");
    await owner.getByRole("button", { name: "Mint code" }).click();
    const row = owner.getByRole("row").filter({ hasText: "Sam" });
    const code = (await row.getByRole("cell").nth(1).textContent()) ?? "";

    const family = owner.getByRole("listitem", { name: "Family", exact: true });
    await family.getByRole("button", { name: "Edit guests" }).click();
    await family.getByRole("button", { name: "Deselect all" }).click();
    await family.getByLabel(/^Sam/).check();
    await family.getByRole("button", { name: "Save guests" }).click();
    await family.getByRole("button", { name: "Edit guests" }).waitFor();
    await gateExample(owner, "Family");

    const guest = await freshPage(browser);
    await guest.goto(at("hub"));
    await guest.getByLabel("Access code").fill(code);
    await guest.getByRole("button", { name: "Sign in" }).click();
    await guest.getByText("Signed in as Sam").waitFor();
    const launcherGatedToFamily = await launcherApps(guest, at("hub"));
    await openUntil(guest, at("example"), 200);
    await guest.goto(at("hub"));
    await guest.getByRole("link", { name: "example" }).click();
    await guest.waitForURL(at("example"));
    const heading = await guest.getByRole("heading").textContent();
    const openedAt = guest.url();

    await gateExample(owner, "Friends");
    const launcherGatedToFriends = await launcherApps(guest, at("hub"));
    const example = await openUntil(guest, at("example"), 404);

    return {
      launcherGatedToFamily,
      openedAt,
      heading,
      launcherGatedToFriends,
      example,
    };
  } finally {
    await browser.close();
  }
}
