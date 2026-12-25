import { expect, test as base, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";

const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

type Join = (options?: { phone?: boolean }) => Promise<Page>;

/** Each person has their own browser. At the end they say goodbye, so nobody is paired with a ghost later. */
export const test = base.extend<{ join: Join }>({
  join: async ({ browser }, provide) => {
    const goodbyes: Array<() => Promise<void>> = [];
    await provide(async ({ phone = false } = {}) => {
      const context = await browser.newContext(phone ? PHONE : undefined);
      const page = await context.newPage();
      let server = "";
      page.on("request", (request) => {
        const [origin, path] = request.url().split("/api/");
        if (path) server = origin;
      });
      goodbyes.push(async () => {
        const token = await page.evaluate(() => {
          const stored = sessionStorage.getItem("bship:session") ?? localStorage.getItem("bship:session");
          return stored && (JSON.parse(stored) as { token: string }).token;
        });
        if (token) await context.request.post(`${server}/api/session/logout`, { headers: { "X-Session-Token": token } });
        await context.close();
      });
      return page;
    });
    for (const goodbye of goodbyes) await goodbye();
  },
});

export { expect };

export const rivalSea = (page: Page) => page.locator(".battle-rival");
export const ownFleet = (page: Page) => page.locator(".battle-own");
/** "Tu turno", "Turno de bruno", "Ganaste". */
export const marker = (page: Page) => page.locator(".battle-news");
/** What happened last, under the boards. */
export const line = (page: Page) => page.locator(".battle-line");
export const cell = (board: Page | Locator, name: string) => board.locator(`[data-cell="${name}"]`);

/** The tab in view of the panel to come in. The other two stay on the page, hidden. */
export const access = (page: Page) => page.getByRole("tabpanel");

export async function enterAsGuest(page: Page, name: string, button = "Buscar rival") {
  await page.getByLabel("Nombre").fill(name);
  await page.getByRole("button", { name: button }).click();
}

export async function placeAtRandom(page: Page, confirm = "Confirmar flota") {
  await page.getByRole("button", { name: "Al azar" }).click();
  await page.getByRole("button", { name: confirm }).click();
  await expect(page.locator(".battle")).toBeVisible();
}

/** Shoots at the first cell that is still possible and waits for the answer. */
export async function shootAnywhere(page: Page) {
  const target = rivalSea(page).locator("[data-interactive]").first();
  const name = (await target.getAttribute("data-cell"))!;
  await target.click();
  await expect(cell(rivalSea(page), name)).not.toHaveAccessibleName(/sin tiro|en camino/);
  return name;
}
