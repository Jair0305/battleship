import type { Page } from "@playwright/test";
import { access, cell, enterAsGuest, expect, line, marker, ownFleet, placeAtRandom, rivalSea, shootAnywhere, test } from "./people";

test("two people find each other, fight, play again and one leaves", async ({ join }) => {
  const alba = await join();
  const bruno = await join({ phone: true });

  await alba.goto("/");
  await enterAsGuest(alba, "alba");
  await expect(alba.getByRole("heading", { name: "Esperando rival" })).toBeVisible();
  await bruno.goto("/");
  await enterAsGuest(bruno, "bruno");
  await expect(bruno.getByRole("heading", { name: "alba es tu rival" })).toBeVisible();
  expect(new URL(bruno.url()).pathname).toBe(new URL(alba.url()).pathname);
  await alba.getByRole("button", { name: "Estoy listo" }).click();
  await bruno.getByRole("button", { name: "Estoy listo" }).tap();

  // Ships cannot touch, and one already placed can be moved.
  const board = alba.getByRole("grid", { name: "Tu tablero" });
  await cell(board, "C3").click();
  await cell(board, "D3").click();
  await expect(alba.getByText("Los barcos no pueden tocarse.")).toBeVisible();
  await cell(board, "F3").click();
  await cell(board, "F3").click();
  await cell(board, "H3").click();
  await expect(cell(board, "F3")).toHaveAccessibleName("F3, libre");
  await expect(cell(board, "H5")).toHaveAccessibleName("H5, Crucero 1");
  await placeAtRandom(bruno);
  // The table changed, and what is still missing did not.
  await expect(alba.getByText("bruno ya colocó su flota.")).toBeVisible();
  await expect(alba.getByRole("button", { name: /Cruceros/ })).toContainText("Falta 1");
  await placeAtRandom(alba);

  const [first, second] = /Tu turno/.test(await marker(alba).innerText()) ? [alba, bruno] : [bruno, alba];
  await expect(first).toHaveTitle("Tu turno");
  await expect(second).toHaveTitle(first === alba ? "Turno de alba" : "Turno de bruno");
  const shot = await shootAnywhere(first);
  await expect(cell(ownFleet(second), shot)).toHaveAccessibleName(/último tiro/);

  // On the phone the chat is closed: a message is counted and moves no button.
  const giveUp = bruno.getByRole("button", { name: "Rendirse" });
  const before = await giveUp.boundingBox();
  await alba.getByLabel("Mensaje").fill("Suerte");
  await alba.getByRole("button", { name: "Enviar" }).click();
  await expect(bruno.getByRole("button", { name: "Chat 1 sin leer" })).toBeVisible();
  expect(await giveUp.boundingBox()).toEqual(before);

  // A guest who reloads is still in the match.
  await alba.reload();
  await expect(rivalSea(alba)).toBeVisible();
  await expect(alba.locator(".battle-name").first()).toContainText("bruno");

  // alba is still thinking about it when bruno does it.
  await alba.getByRole("button", { name: "Rendirse" }).click();
  await expect(alba.getByRole("dialog")).toContainText("bruno gana la partida.");
  await giveUp.tap();
  await expect(bruno.getByRole("dialog")).toContainText("alba gana la partida.");
  await bruno.getByRole("dialog").getByRole("button", { name: "Rendirse" }).tap();
  await expect(marker(bruno)).toContainText("Perdiste");
  await expect(marker(alba)).toContainText("Ganaste");
  await expect(line(alba)).toContainText("bruno se rindió.");
  await expect(rivalSea(alba).locator('[aria-label*="Acorazado"]')).toHaveCount(4);

  await bruno.getByRole("button", { name: "Revancha" }).tap();
  await expect(line(alba)).toContainText("bruno quiere la revancha.");
  await alba.getByRole("button", { name: "Revancha" }).click();
  await expect(alba.getByRole("grid", { name: "Tu tablero" })).toBeVisible();
  await expect(alba.getByRole("dialog")).toHaveCount(0);
  await placeAtRandom(alba);
  await placeAtRandom(bruno);

  // Leaving in the middle of the match loses it, and whoever stays knows who left.
  await bruno.getByRole("button", { name: "Menú" }).tap();
  await bruno.getByRole("button", { name: "Salir", exact: true }).tap();
  await bruno.getByRole("button", { name: "Salir y perder" }).tap();
  await expect(bruno.getByRole("button", { name: "Buscar rival" })).toBeVisible();
  await expect(line(alba)).toContainText("bruno se fue de la mesa.");
  await expect(alba.getByRole("button", { name: "Revancha" })).toHaveCount(0);
  await expect(alba.getByRole("button", { name: "Buscar rival" })).toBeVisible();

  // alba only looks at the result, so nothing says that a rival is wanted there.
  await bruno.goto(alba.url());
  await expect(bruno.getByText("alba está en")).toContainText("Hay un lugar libre.");
  await alba.getByRole("link", { name: "Duelos" }).click();
  await expect(alba.getByRole("listitem").filter({ hasText: "Tu mesa" })).toContainText("partida terminada");
});

/** The server does what is asked, but its answer stays on the way until it is let go. */
async function holdAnswers(page: Page, action: string) {
  const { promise: held, resolve: letGo } = Promise.withResolvers<void>();
  await page.route(`**/api/mesas/*/${action}`, async (route) => {
    const response = await route.fetch();
    await held;
    await route.fulfill({ response });
  });
  return letGo;
}

test("what is tapped before the last answer arrives is not lost", async ({ join }) => {
  const alba = await join();
  const bruno = await join({ phone: true });
  for (const [page, name] of [[alba, "alba"], [bruno, "bruno"]] as const) {
    await page.goto("/");
    await enterAsGuest(page, name);
    await page.waitForURL(/\/juego\/\d+$/);
  }
  for (const page of [alba, bruno]) await page.getByRole("button", { name: "Estoy listo" }).click();
  for (const page of [bruno, alba]) await placeAtRandom(page);
  const [first, second] = /Tu turno/.test(await marker(alba).innerText()) ? [alba, bruno] : [bruno, alba];

  // The live message shows the hit, and that it is still their turn, before the answer to the shot.
  const [hit, next] = await ownFleet(second).locator('[aria-label*="Acorazado"]')
    .evaluateAll((cells) => cells.map((ship) => ship.getAttribute("data-cell")!));
  const answerShots = await holdAnswers(first, "shots");
  await cell(rivalSea(first), hit).click();
  await expect(line(first)).toContainText("Tira otra vez.");
  await expect(cell(rivalSea(first), next)).toHaveAttribute("data-interactive");
  await cell(rivalSea(first), next).click();
  await expect(cell(ownFleet(second), next)).toHaveAccessibleName(/último tiro/);
  answerShots();

  // A cut is told while it lasts, and nobody has to do anything for the message to go away.
  await first.route("**/api/mesas/**", (route) => route.abort());
  await rivalSea(first).locator("[data-interactive]").first().click();
  const cut = first.getByText("No hay conexión con el servidor.");
  await expect(cut).toBeVisible();
  await first.unroute("**/api/mesas/**");
  await expect(cut).toHaveCount(0);

  // It also offers the rematch before whoever gave up gets their answer.
  const answerResign = await holdAnswers(first, "resign");
  await first.getByRole("button", { name: "Rendirse" }).click();
  await first.getByRole("dialog").getByRole("button", { name: "Rendirse" }).click();
  const rematch = first.getByRole("button", { name: "Revancha" });
  await rematch.click();
  await expect(rematch).toHaveAttribute("aria-busy", "true");
  answerResign();
  await expect(line(second)).toContainText("quiere la revancha.");
});

test("leaving asks first also when the server cannot say whether a match is running", async ({ join }) => {
  const alba = await join();
  await alba.goto("/");
  await enterAsGuest(alba, "alba");
  const waiting = alba.getByRole("heading", { name: "Esperando rival" });
  await expect(waiting).toBeVisible();
  await alba.route("**/api/lobby", (route) => route.abort());
  const leave = alba.getByRole("button", { name: "Salir", exact: true });
  const dialog = alba.getByRole("dialog", { name: "Salir" });

  await leave.click();
  await expect(dialog).toContainText("No se pudo saber si tienes una partida en curso.");
  await dialog.getByRole("button", { name: "Seguir jugando" }).click();
  await expect(waiting).toBeVisible();

  await leave.click();
  await dialog.getByRole("button", { name: "Salir" }).click();
  await expect(alba.getByRole("button", { name: "Buscar rival" })).toBeVisible();
});

test("a table comes back by itself when the server was starting again", async ({ join }) => {
  const alba = await join();
  await alba.goto("/");
  await enterAsGuest(alba, "alba");
  const waiting = alba.getByRole("heading", { name: "Esperando rival" });
  await expect(waiting).toBeVisible();
  // What the proxy says while there is no server behind it.
  await alba.route("**/api/**", (route) => route.fulfill({ status: 502, contentType: "text/html", body: "Bad Gateway" }));
  await alba.reload();
  await expect(alba.getByRole("heading", { name: "Sin conexión con el servidor" })).toBeVisible();
  await alba.unroute("**/api/**");
  await expect(waiting).toBeVisible();
});

test("a rival who sits down before the server hears what the page wants shows up anyway", async ({ join }) => {
  const alba = await join();
  const { promise: asked, resolve: ask } = Promise.withResolvers<void>();
  const { promise: held, resolve: letGo } = Promise.withResolvers<void>();
  await alba.routeWebSocket(/\/ws\//, (page) => {
    const server = page.connectToServer();
    page.onMessage(async (message) => {
      if (String(message).includes("/topic/mesas/")) {
        ask();
        await held;
      }
      server.send(message);
    });
  });
  await alba.clock.install();
  await alba.goto("/");
  await enterAsGuest(alba, "alba");
  await asked;
  // However long the rival takes to come, for this page it is the same moment.
  await alba.clock.pauseAt(Date.now() + 1000);
  await expect(alba.getByRole("heading", { name: "Esperando rival" })).toBeVisible();

  const bruno = await join();
  await bruno.goto("/");
  await enterAsGuest(bruno, "bruno");
  await expect(bruno.getByRole("heading", { name: "alba es tu rival" })).toBeVisible();
  letGo();
  await alba.clock.resume();
  await expect(alba.getByRole("heading", { name: "bruno es tu rival" })).toBeVisible();
});

test("a link leads to the table, also for whoever only watches", async ({ join }) => {
  const alba = await join();
  await alba.goto("/");
  await enterAsGuest(alba, "alba");
  await alba.waitForURL(/\/juego\/\d+$/);
  await expect(alba.getByLabel("Enlace de la mesa")).toHaveValue(alba.url());

  const bruno = await join();
  await bruno.goto(alba.url());
  await expect(bruno.getByText("alba espera rival")).toBeVisible();
  await enterAsGuest(bruno, "bruno", "Entrar a la mesa");
  for (const page of [alba, bruno]) await page.getByRole("button", { name: "Estoy listo" }).click();
  for (const page of [alba, bruno]) await placeAtRandom(page);

  const caro = await join();
  await caro.goto(alba.url());
  await enterAsGuest(caro, "caro", "Entrar a la mesa");
  await expect(caro.getByRole("grid", { name: "Mar de alba" })).toBeVisible();
  await expect(caro.getByRole("grid", { name: "Mar de bruno" })).toBeVisible();
  await expect(caro.locator("[data-interactive]")).toHaveCount(0);
  await expect(caro.getByRole("button", { name: "Rendirse" })).toHaveCount(0);

  // Whatever is written below the boards leaves them where they are.
  const words = "Hola a los dos. Voy a mirar toda la partida desde aquí, sin decir dónde están los barcos de nadie.";
  const place = await ownFleet(alba).boundingBox();
  await caro.getByLabel("Mensaje").fill(words);
  await caro.getByRole("button", { name: "Enviar" }).click();
  await expect(alba.getByRole("log")).toContainText(words);
  expect(await ownFleet(alba).boundingBox()).toEqual(place);

  // The end of the match does not move the way out of whoever watches.
  const out = caro.getByRole("button", { name: "Salir de la mesa" });
  const before = await out.boundingBox();
  await bruno.getByRole("button", { name: "Rendirse" }).click();
  await bruno.getByRole("dialog").getByRole("button", { name: "Rendirse" }).click();
  await expect(line(caro)).toContainText("bruno se rindió.");
  expect(await out.boundingBox()).toEqual(before);
});

test("the opening never covers a table opened from its link", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/juego/1");
  expect(await page.locator(".ui-opening").count()).toBe(0);
  await page.goto("/");
  await expect(page.locator(".ui-opening")).toBeVisible();
  await context.close();
});

test("the menu of a phone leads to the entry and leaves nothing over it", async ({ join }) => {
  const page = await join({ phone: true });
  await page.goto("/practica");
  await page.getByRole("button", { name: "Menú" }).tap();
  await page.getByRole("dialog").getByRole("link", { name: "Entrar" }).tap();
  await page.waitForURL(/\/login$/);
  const user = access(page).getByLabel("Usuario");
  await user.tap();
  await expect(user).toBeFocused();
});

test("a ranking that could not be read can be asked for again", async ({ join }) => {
  const page = await join();
  // The page also reads it on its own when the live connection opens, so here it only works for whoever asks.
  const asked = () => page.evaluate(() => document.body.dataset.asked === "yes");
  await page.route("**/api/ranking/historico", async (route) => (await asked() ? route.continue() : route.abort()));
  await page.goto("/clasificacion");
  const problem = page.getByText("No hay conexión con el servidor.");
  await expect(problem).toBeVisible();
  const again = page.getByRole("button", { name: "Intentar de nuevo" });
  await again.evaluate((button) => button.addEventListener("click", () => { document.body.dataset.asked = "yes"; }));
  await again.click();
  await expect(problem).toHaveCount(0);
  await expect(page.getByRole("table").or(page.getByText("Todavía no hay partidas entre dos cuentas."))).toBeVisible();
});

test("a session the server does not know ends with a reason", async ({ join }) => {
  const page = await join();
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seen")) return;
    sessionStorage.setItem("seen", "yes");
    sessionStorage.setItem("bship:session", JSON.stringify({ id: 1, token: "lost", displayName: "alba", guest: true }));
  });
  await page.goto("/");
  await expect(page.getByText("Tu sesión terminó. Entra otra vez para seguir jugando.")).toBeVisible();
  await page.getByRole("tab", { name: "Entrar" }).click();
  await access(page).getByLabel("Usuario").fill("nadie-con-este-nombre");
  await access(page).getByLabel("Contraseña").fill("equivocada");
  await access(page).getByRole("button", { name: "Entrar" }).click();
  await expect(access(page).getByLabel("Contraseña")).toHaveAttribute("aria-invalid", "true");
  await expect(access(page).getByLabel("Contraseña")).toBeFocused();
});
