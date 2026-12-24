import { cell, expect, line, marker, ownFleet, placeAtRandom, rivalSea, shootAnywhere, test } from "./people";

test("a match against the computer goes on to the end and counts", async ({ join }) => {
  const page = await join();
  // Without motion the computer answers at once.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/practica");
  await page.getByRole("button", { name: /Cadete/ }).click();
  await placeAtRandom(page, "Empezar partida");
  for (let shot = 0; shot < 100; shot += 1) {
    await expect(marker(page)).toContainText(/Tu turno|Ganaste|Perdiste/);
    if (!/Tu turno/.test(await marker(page).innerText())) break;
    await shootAnywhere(page);
  }
  await expect(marker(page)).toContainText(/(Ganaste|Perdiste)\s*\d+ tiros/);
  const won = /Ganaste/.test(await marker(page).innerText());
  await page.getByRole("button", { name: "Historial" }).click();
  await expect(page.locator("#historial li").first()).toContainText("Hundido");
  await page.getByRole("button", { name: "Cambiar nivel" }).click();
  await expect(page.getByRole("button", { name: /Cadete/ })).toContainText(won ? "Ganadas 1, perdidas 0" : "Ganadas 0, perdidas 1");
});

test("on a phone everything is in view and nothing covers or moves the boards", async ({ join }) => {
  const page = await join({ phone: true });
  await page.goto("/practica");
  await page.getByRole("button", { name: /Capitán/ }).tap();
  await placeAtRandom(page, "Empezar partida");

  // Whose turn it is changes all the time: neither the boards, the ships left nor the buttons may move with it.
  const still = [
    rivalSea(page).getByRole("grid"),
    ownFleet(page).getByRole("grid"),
    page.getByRole("img", { name: /barcos a flote/ }).first(),
    page.getByRole("img", { name: /barcos a flote/ }).last(),
    page.getByRole("button", { name: "Historial" }),
  ];
  const places = () => Promise.all(still.map((part) => part.boundingBox()));
  const covered = () => page.locator(".battle [data-cell]").evaluateAll((cells) => cells.filter((item) => {
    const { left, top, width, height } = item.getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, top + height / 2) !== item;
  }).length);
  const start = await places();
  for (const part of [marker(page), rivalSea(page), ownFleet(page), line(page), page.getByRole("button", { name: "Rendirse" })]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  for (let turn = 0; turn < 4; turn += 1) {
    await expect(marker(page)).toContainText("Tu turno");
    await shootAnywhere(page);
    expect(await covered()).toBe(0);
    expect(await places()).toEqual(start);
  }
  await page.getByRole("button", { name: "Rendirse" }).tap();
  await page.getByRole("dialog").getByRole("button", { name: "Rendirse" }).tap();
  await expect(marker(page)).toContainText("Perdiste");
  expect(await covered()).toBe(0);
  expect(await places()).toEqual(start);
});

test("the whole match can be played with the keyboard", async ({ join }) => {
  const page = await join();
  await page.goto("/practica");
  await page.getByRole("button", { name: /Almirante/ }).press("Enter");
  // The focus goes to the board. Four squares down, turned: from B2 to E2.
  await expect(cell(page, "A1")).toBeFocused();
  for (const key of ["ArrowDown", "ArrowRight", "r", "Enter"]) await page.keyboard.press(key);
  await expect(cell(page, "E2")).toHaveAccessibleName("E2, Acorazado");
  await page.getByRole("button", { name: "Al azar" }).press("Enter");
  await page.getByRole("button", { name: "Empezar partida" }).press("Enter");

  const sea = rivalSea(page);
  await expect(cell(sea, "A1")).toBeFocused();
  await expect(page.locator('.battle [data-cell][tabindex="0"]')).toHaveCount(2);
  for (const key of ["End", "ArrowDown", "ArrowLeft"]) await page.keyboard.press(key);
  await expect(cell(sea, "B9")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(cell(sea, "B9")).toHaveAccessibleName(/^B9, (agua|impacto|hundido)/);
  await expect(line(page)).not.toContainText("Empiezas tú.");

  // Giving up leads to the result and not to the next button: a second Enter must not start another match.
  await page.getByRole("button", { name: "Rendirse" }).press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Rendirse" }).press("Enter");
  await expect(marker(page)).toContainText("Perdiste");
  await expect(marker(page)).toBeFocused();
});
