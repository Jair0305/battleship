import type { Page } from "@playwright/test";
import { cell, enterAsGuest, expect, marker, placeAtRandom, shootAnywhere, test } from "./people";
import { effectsOf, expectEffects, layers, listenTo, lookAway, loudness } from "./sound";

const music = (page: Page) => page.getByRole("button", { name: "Música", exact: true });
const effects = (page: Page) => page.getByRole("button", { name: "Efectos de sonido", exact: true });
const LANDING = /^(water|hit|sunk)$/;

/** The first gesture lets a page sound, and then its files have to arrive. */
async function wake(page: Page) {
  await expect(music(page)).toBeVisible();
  await page.mouse.click(4, 300);
  await expect.poll(() => page.evaluate(() => window.heard.started.some((one) => one.loop)), { timeout: 20_000 }).toBe(true);
}

/** Keeps an address waiting until somebody calls what it returns. */
async function hold(page: Page, address: string) {
  let bring!: () => void;
  const brought = new Promise<void>((resolve) => { bring = resolve; });
  await page.route(address, async (route) => {
    await brought;
    await route.continue();
  });
  return bring;
}

/** Says that it opens webm, and then Web Audio does not. */
function withoutWebm(page: Page) {
  return page.addInitScript(() => {
    const { decodeAudioData } = BaseAudioContext.prototype;
    BaseAudioContext.prototype.decodeAudioData = function (data, ...rest) {
      const webm = new DataView(data).getUint32(0) === 0x1a45dfa3;
      return webm ? Promise.reject(new DOMException("Unable to decode audio data", "EncodingError")) : Reflect.apply(decodeAudioData, this, [data, ...rest]);
    };
  });
}

test("a page neither downloads nor plays anything before somebody touches it", async ({ join }) => {
  const page = await join();
  const files: string[] = [];
  const complaints: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/sound/")) files.push(new URL(request.url()).pathname); });
  page.on("console", (message) => { if (message.type() !== "info") complaints.push(message.text()); });
  await listenTo(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Buscar rival" })).toBeVisible();
  await page.waitForTimeout(500);
  expect(files).toEqual([]);
  expect(await page.evaluate(() => window.heard.started)).toEqual([]);

  await page.mouse.click(4, 300);
  await expect.poll(() => loudness(page), { timeout: 20_000 }).toBeGreaterThan(0.003);
  expect(files.map((file) => file.match(/\/sound\/(\w+)/)![1]).sort()).toEqual(["effects", "lobby"]);
  expect(complaints.filter((text) => /audio/i.test(text))).toEqual([]);
});

test("the music and the effects are turned off apart, at once, and stay off", async ({ join }) => {
  const page = await join();
  await listenTo(page);
  await page.goto("/practica");
  await wake(page);
  await expect(music(page)).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => loudness(page)).toBeGreaterThan(0.003);

  await music(page).click();
  await expect(music(page)).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => loudness(page), { timeout: 2_000 }).toBeLessThan(0.0001);
  await effectsOf(page);
  await page.getByRole("button", { name: /Cadete/ }).click();
  await expectEffects(page, "tap");

  // The one that answers is the sound itself.
  await effects(page).click();
  await expect(effects(page)).toHaveAttribute("aria-pressed", "false");
  await effects(page).click();
  await expectEffects(page, "on");
  await effects(page).click();
  // With nothing to play the audio rests, and lets the computer sleep.
  await expect.poll(() => page.evaluate(() => window.heard.meter!.context.state)).toBe("suspended");
  // It also answers when it has to wake up first.
  await effects(page).click();
  await expectEffects(page, "on");
  await effects(page).click();

  await page.reload();
  for (const control of [music(page), effects(page)]) await expect(control).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: /Cadete/ }).click();
  await placeAtRandom(page, "Empezar partida");
  await shootAnywhere(page);
  expect(await page.evaluate(() => window.heard.started)).toEqual([]);
});

test("a browser that cannot open the first format gets the music and the effects in the other", async ({ join }) => {
  const page = await join();
  await listenTo(page);
  await withoutWebm(page);
  await page.goto("/practica");
  await wake(page);
  await effectsOf(page);
  await page.getByRole("button", { name: /Cadete/ }).click();
  await expectEffects(page, "tap");
});

test("the music of the lobby goes on until the one of the game is here", async ({ join }) => {
  const page = await join();
  await listenTo(page);
  const bring = await hold(page, "**/sound/game.*");
  await page.goto("/practica");
  await wake(page);
  await effects(page).click();
  await page.getByRole("button", { name: /Cadete/ }).click();
  await page.waitForTimeout(1_500);
  expect(await layers(page)).toBe(1);
  expect(await loudness(page)).toBeGreaterThan(0.003);
  bring();
  await expect.poll(() => layers(page)).toBe(3);
});

test("placing a fleet and fighting with it sound like what happens", async ({ join }) => {
  const page = await join();
  await listenTo(page);
  await page.goto("/practica");
  await wake(page);
  await page.getByRole("button", { name: /Cadete/ }).click();
  const board = page.getByRole("grid", { name: "Tu tablero" });
  await expect(board).toBeVisible();
  await effectsOf(page);

  await cell(board, "A1").click();
  expect(await expectEffects(page, "place")).toEqual(["place"]);
  await cell(board, "B2").click();
  expect(await expectEffects(page, "refuse")).toEqual(["refuse"]);
  await cell(board, "A1").click();
  expect(await expectEffects(page, "lift")).toEqual(["lift"]);
  // What a button does takes the place of its own sound.
  await page.getByRole("button", { name: "Girar" }).click();
  expect(await expectEffects(page, "rotate")).toEqual(["rotate"]);
  await page.getByRole("button", { name: "Al azar" }).click();
  expect(await expectEffects(page, "place")).toEqual(["place", "place", "place", "place"]);
  await page.getByRole("button", { name: "Empezar partida" }).click();
  expect(await expectEffects(page, "horn")).toEqual(["horn"]);

  await shootAnywhere(page);
  expect((await expectEffects(page, "fire", LANDING))[0]).toBe("fire");
  // The battle has its own music.
  expect(await page.evaluate(() => performance.getEntriesByType("resource").some(({ name }) => /\/sound\/game\./.test(name)))).toBe(true);

  await page.getByRole("button", { name: "Rendirse" }).click();
  await expectEffects(page, "open");
  await page.getByRole("dialog").getByRole("button", { name: "Rendirse" }).click();
  const end = await expectEffects(page, "loss");
  expect(end.filter((name) => name === "loss")).toHaveLength(1);
});

test("a duel is heard from both sides, also by whoever waits in another tab", async ({ join }) => {
  const [alba, bruno] = [await join(), await join({ phone: true })];
  for (const page of [alba, bruno]) await listenTo(page);
  await alba.goto("/");
  await enterAsGuest(alba, "alba");
  await expect(alba.getByRole("heading", { name: "Esperando rival" })).toBeVisible();
  await wake(alba);
  await effectsOf(alba);

  // The music rests while nobody looks, and what alba waits for still calls her.
  await lookAway(alba, true);
  await expect.poll(() => loudness(alba), { timeout: 4_000 }).toBeLessThan(0.0001);
  await bruno.goto("/");
  await enterAsGuest(bruno, "bruno");
  await expect(bruno.getByRole("heading", { name: "alba es tu rival" })).toBeVisible();
  await expectEffects(alba, "arrival");
  await bruno.getByRole("button", { name: "Estoy listo" }).tap();
  await expectEffects(alba, "on");
  await alba.getByRole("button", { name: "Estoy listo" }).click();
  await expectEffects(bruno, "on");
  await lookAway(alba, false);

  await effectsOf(alba);
  await placeAtRandom(bruno);
  await expectEffects(alba, "on");
  await placeAtRandom(alba);
  const [first, second] = /Tu turno/.test(await marker(alba).innerText()) ? [alba, bruno] : [bruno, alba];
  await expectEffects(first, "horn", "turn");
  expect(await expectEffects(second, "horn")).not.toContain("turn");

  // Each shot is heard by who makes it and by who gets it.
  await shootAnywhere(first);
  await expectEffects(first, "fire", LANDING);
  await expectEffects(second, "fire", LANDING);
  // From another tab only the turn is heard. A hit keeps it, so it may take a few shots.
  await lookAway(second, true);
  while (/Tu turno/.test(await marker(first).innerText())) await shootAnywhere(first);
  await expect(marker(second)).toContainText("Tu turno");
  await lookAway(second, false);

  await effectsOf(bruno);
  await alba.getByLabel("Mensaje").fill("Suerte");
  await effectsOf(alba);
  await alba.getByRole("button", { name: "Enviar" }).click();
  await expectEffects(bruno, "message");

  await bruno.getByRole("button", { name: "Rendirse" }).tap();
  await bruno.getByRole("dialog").getByRole("button", { name: "Rendirse" }).tap();
  const [winner, loser] = await Promise.all([expectEffects(alba, "win"), expectEffects(bruno, "loss")]);
  expect(winner).not.toContain("message");
  expect(loser).not.toContain("win");
  await bruno.getByRole("button", { name: "Revancha" }).tap();
  await expectEffects(alba, "arrival");
  await bruno.getByRole("button", { name: "Salir de la mesa" }).tap();
  await expectEffects(alba, "close");
});

test("a rival who comes while the connection is down is heard once it is back, also from another tab", async ({ join }) => {
  const [alba, bruno] = [await join(), await join()];
  await listenTo(alba);
  let cut = () => {};
  await alba.routeWebSocket(/\/ws\//, (page) => {
    page.connectToServer();
    cut = () => void page.close();
  });
  await alba.goto("/");
  await enterAsGuest(alba, "alba");
  await expect(alba.getByRole("heading", { name: "Esperando rival" })).toBeVisible();
  await wake(alba);
  await lookAway(alba, true);
  await alba.route("**/ws/info*", (route) => route.abort());
  cut();
  await effectsOf(alba);
  await bruno.goto("/");
  await enterAsGuest(bruno, "bruno");
  await expect(bruno.getByRole("heading", { name: "alba es tu rival" })).toBeVisible();
  expect(await effectsOf(alba)).toEqual([]);
  await alba.unroute("**/ws/info*");
  await expectEffects(alba, "arrival");
});

test("only the turn calls whoever is looking at another tab", async ({ join }) => {
  const [alba, bruno] = [await join(), await join()];
  for (const page of [alba, bruno]) await listenTo(page);
  await alba.goto("/");
  await enterAsGuest(alba, "alba");
  await bruno.goto("/");
  await enterAsGuest(bruno, "bruno");
  for (const page of [alba, bruno]) await page.getByRole("button", { name: "Estoy listo" }).click();
  for (const page of [alba, bruno]) {
    await wake(page);
    await placeAtRandom(page);
  }
  const [first, second] = /Tu turno/.test(await marker(alba).innerText()) ? [alba, bruno] : [bruno, alba];
  await expectEffects(second, "horn");
  await lookAway(second, true);
  do await shootAnywhere(first); while (/Tu turno/.test(await marker(first).innerText()));
  expect(await expectEffects(second, "turn")).toEqual(["turn"]);
});
