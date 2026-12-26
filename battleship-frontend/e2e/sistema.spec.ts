import { expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

/*
 * What each shared piece does when something happens to it. The tests run on /sistema, the page that shows every piece
 * in every state. This file is the same in Buscaminas and in Battleship.
 */

let page: Page;

/**
 * All the tests of a group share one page, because loading it takes longer than any of them. Each one leaves it at
 * rest, and after a failure Playwright goes on with a new page.
 */
async function open(browser: Browser, options: BrowserContextOptions) {
  page = await browser.newPage({ reducedMotion: "reduce", ...options });
  await page.clock.install();
  const answer = await page.goto("/sistema");
  if (answer?.status() === 404) {
    const reason = "Skipped: this server has no /sistema page, which only exists in development.";
    console.log(reason);
    test.skip(true, reason);
  }
  await page.locator("#sistema[data-ready]").waitFor();
}

/** Every other test turns it off, in playwright.config.ts. */
test.describe("the opening", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  const cover = (tab: Page) => tab.locator(".ui-opening");

  test("covers the page once per tab", async ({ page: tab }) => {
    await tab.goto("/");
    await expect(cover(tab)).toBeVisible();
    await expect(cover(tab)).toHaveCount(0);
    await tab.reload();
    expect(await cover(tab).count()).toBe(0);
  });

  test("a key skips it and presses nothing behind", async ({ page: tab }) => {
    await tab.goto("/");
    const way = tab.getByRole("tab", { name: "Entrar" });
    await way.focus();
    await tab.keyboard.press("Enter");
    await expect(cover(tab)).toHaveCount(0);
    await expect(way).toHaveAttribute("aria-selected", "false");
    await tab.keyboard.press("Enter");
    await expect(way).toHaveAttribute("aria-selected", "true");
  });

  for (const [reason, prepare] of [
    ["without motion", (tab: Page) => tab.emulateMedia({ reducedMotion: "reduce" })],
    ["when the video does not arrive", (tab: Page) => tab.route("**/brand/*.mp4", route => route.abort())],
  ] as const) {
    test(`${reason} it is the logo, for a moment`, async ({ page: tab }) => {
      await prepare(tab);
      // It is there for a moment, which may pass before a loaded machine finishes opening the page.
      const logo = expect(cover(tab).getByRole("img", { name: "NightlyGames" })).toHaveCSS("opacity", "1");
      await tab.goto("/");
      await logo;
      await expect(cover(tab).locator("video")).toHaveCount(0);
      await expect(cover(tab)).toHaveCount(0);
    });
  }
});

/** Nothing that takes a while ends until the test moves the clock. It stops a second ahead, for a loaded machine. */
const stopClock = async () => page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));

const sample = () => page.locator("#sistema");
const header = () => page.locator("#sistema > header");
const region = (name: string) => sample().getByRole("region", { name, exact: true });
const dialog = (name: string | RegExp) => sample().getByRole("dialog", { name, exact: true });
const closeToast = () => page.getByRole("button", { name: "Cerrar aviso" });

/** The form of one of the ways in, with its tab chosen. */
async function wayIn(name: string) {
  const access = region("Entrar a jugar");
  await access.getByRole("tab", { name }).click();
  return access.getByRole("tabpanel", { name });
}

const focusIsIn = (name: string | RegExp) => dialog(name).evaluate(element => element.contains(document.activeElement));

/** The most the toast covers of a board, in square pixels, while the page scrolls past it. */
async function coveredByToast() {
  await region("Tablero").getByRole("button", { name: "Copiar enlace" }).click();
  await closeToast().focus(); // so that it stays
  const most = await closeToast().evaluate(async button => {
    const toast = button.parentElement!;
    const board = document.querySelector("#tablero .ui-board")!;
    const first = board.getBoundingClientRect().top + scrollY - innerHeight;
    let covered = 0;
    for (let top = first; top <= first + innerHeight + board.clientHeight; top += 60) {
      scrollTo({ top, behavior: "instant" });
      for (let frame = 0; frame < 2; frame += 1) await new Promise(requestAnimationFrame);
      const [a, b] = [toast.getBoundingClientRect(), board.getBoundingClientRect()];
      const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      covered = Math.max(covered, Math.max(0, width) * Math.max(0, height));
    }
    return covered;
  });
  await closeToast().press("Enter");
  return most;
}

test.describe("on a computer", () => {
  test.beforeAll(({ browser }) => open(browser, { viewport: { width: 1280, height: 800 } }));
  test.afterAll(() => page.close());

  test("a waiting button keeps its box, its name and the focus, and a second click does nothing", async () => {
    const group = sample().getByRole("group", { name: "un clic, una mesa" });
    const create = group.getByRole("button", { name: "Crear mesa", exact: true });
    await create.focus();
    const rest = (await create.boundingBox())!;
    await stopClock();
    await page.keyboard.press("Enter");
    await expect(create).toHaveAttribute("aria-busy", "true");
    expect(await create.boundingBox()).toEqual(rest);
    await page.mouse.click(rest.x + rest.width / 2, rest.y + rest.height / 2);
    await page.keyboard.press("Enter");
    await expect(create).toBeFocused();
    await page.clock.runFor(700);
    await expect(create).not.toHaveAttribute("aria-busy");
    await expect(group.getByRole("status")).toHaveText("Mesas creadas: 1");
    await page.clock.resume();
  });

  test("the music and the effects are turned off apart, and every place that has them shows it", async () => {
    // The ones of the header and the ones of the entry.
    const controls = (name: string) => sample().getByRole("group", { name: "Sonido", exact: true }).getByRole("button", { name, exact: true });
    const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem("nightly-sound") ?? "null"));
    const music = controls("Música");
    const effects = controls("Efectos de sonido");
    for (const all of [music, effects]) await expect(all).toHaveCount(2);
    await music.first().click();
    for (const control of await music.all()) await expect(control).toHaveAttribute("aria-pressed", "false");
    for (const control of await effects.all()) await expect(control).toHaveAttribute("aria-pressed", "true");
    expect(await kept()).toEqual({ music: false, effects: true });
    await effects.last().press("Enter");
    for (const control of await effects.all()) await expect(control).toHaveAttribute("aria-pressed", "false");
    await music.last().click();
    await effects.first().click();
    expect(await kept()).toEqual({ music: true, effects: true });
  });

  test("a field answers to its label and reads out its error and its help", async () => {
    const user = region("Campos").getByRole("textbox", { name: "Usuario" });
    await region("Campos").getByText("Usuario", { exact: true }).click();
    await expect(user).toBeFocused();
    await expect(user).toHaveAttribute("aria-invalid", "true");
    await expect(user).toHaveAccessibleDescription("Ese usuario ya existe. Elige otro. De 3 a 32 letras o números.");
  });

  test("options in a field take their name, help and error from it", async () => {
    const who = region("Campos").getByRole("radiogroup", { name: "Quién puede jugarlo" });
    await expect(who.getByRole("radio", { name: "Público", exact: true })).toBeChecked();
    await expect(who).toHaveAccessibleDescription("Aparece en la lista de retos.");
    await who.getByText("Solo yo").click();
    await expect(who.getByRole("radio", { name: "Solo yo", exact: true })).toBeChecked();
    await expect(who).toHaveAccessibleDescription("Nadie más puede verlo.");

    const size = region("Campos").getByRole("radiogroup", { name: "Dificultad" });
    await expect(size).toHaveAttribute("aria-invalid", "true");
    await expect(size).toHaveAccessibleDescription("Elige un tamaño más chico para jugar en este teléfono.");
  });

  test("Tab and the arrows skip the options that are disabled", async () => {
    const series = region("Campos").getByRole("radiogroup", { name: "Partidas" });
    for (const name of ["Una partida", "Al mejor de 3"]) await expect(series.getByRole("radio", { name })).toBeDisabled();
    await region("Campos").getByRole("radiogroup", { name: "Dificultad" }).getByRole("radio", { checked: true }).focus();
    await page.keyboard.press("Tab");
    const tool = (name: string) => region("Opciones y pestañas").getByRole("radio", { name, exact: true });
    await expect(tool("Abrir")).toBeFocused();
    await expect(tool("Despejar")).toBeDisabled();
    await page.keyboard.press("ArrowRight");
    await expect(tool("Marcar")).toBeFocused();
    await expect(tool("Marcar")).toBeChecked();
  });

  test("the arrows, Home and End move through the tabs, which are a single stop of the Tab key", async () => {
    const choices = region("Opciones y pestañas");
    await choices.getByRole("tab", { name: "Invitado" }).focus();
    for (const [key, name] of [["ArrowRight", "Entrar"], ["End", "Crear cuenta"], ["ArrowRight", "Invitado"], ["ArrowLeft", "Crear cuenta"], ["Home", "Invitado"]]) {
      await page.keyboard.press(key);
      await expect(choices.getByRole("tab", { name, exact: true })).toBeFocused();
      await expect(choices.getByRole("tab", { selected: true })).toHaveText(name);
      await expect(choices.getByRole("tabpanel")).toHaveAccessibleName(name);
    }
    await page.keyboard.press("Tab");
    await expect(choices.getByLabel("Apodo")).toBeFocused();
  });

  test("what was typed in a tab is still there after looking at another", async () => {
    const choices = region("Opciones y pestañas");
    await choices.getByLabel("Apodo").fill("alba");
    await choices.getByRole("tab", { name: "Entrar" }).click();
    await expect(choices.getByLabel("Apodo")).toBeHidden();
    await choices.getByRole("tab", { name: "Invitado" }).click();
    await expect(choices.getByLabel("Apodo")).toHaveValue("alba");
  });

  test("closing a dialog gives the focus back to what opened it", async () => {
    const opener = region("Diálogos").getByRole("button", { name: "Ver reglas" });
    for (const close of ["Escape", "Cerrar", "Entendido"]) {
      await opener.press("Enter");
      await expect(dialog(/^Reglas/)).toBeFocused();
      if (close === "Escape") await page.keyboard.press("Escape");
      else await dialog(/^Reglas/).getByRole("button", { name: close }).click();
      await expect(dialog(/^Reglas/)).toBeHidden();
      await expect(opener).toBeFocused();
    }
  });

  test("when what opened a dialog is gone, the focus goes to its section", async () => {
    const tables = region("Mesas");
    await tables.getByRole("button", { name: "Cerrar mesa" }).click();
    await dialog("Cerrar mesa").getByRole("button", { name: "Cerrar mesa" }).click();
    await expect(tables.getByText("Tu mesa espera rival")).toHaveCount(0);
    await expect(tables).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(tables.getByRole("button", { name: "Copiar enlace" })).toBeFocused();
  });

  test("Tab goes around inside an open dialog", async () => {
    await region("Diálogos").getByRole("button", { name: "Ver reglas" }).click();
    for (const key of ["Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
      await page.keyboard.press(key);
      expect(await focusIsIn(/^Reglas/), key).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog(/^Reglas/)).toBeHidden();
  });

  test("a click outside closes a dialog, unless it confirms something or has a form", async () => {
    const outside = () => page.mouse.click(5, 5);
    await region("Diálogos").getByRole("button", { name: "Ver reglas" }).click();
    await outside();
    await expect(dialog(/^Reglas/)).toBeHidden();
    for (const name of ["Rendirse", "Armar una mesa"]) {
      await region("Diálogos").getByRole("button", { name }).click();
      await outside();
      await expect(dialog(name)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog(name)).toBeHidden();
    }
  });

  test("letting go outside of a press that began inside does not close a dialog", async () => {
    await region("Diálogos").getByRole("button", { name: "Ver reglas" }).click();
    const box = (await dialog(/^Reglas/).boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await expect(dialog(/^Reglas/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(/^Reglas/)).toBeHidden();
  });

  test("a form in a dialog starts at its first field, and clean every time", async () => {
    const opener = region("Diálogos").getByRole("button", { name: "Armar una mesa" });
    const form = dialog("Armar una mesa");
    await opener.click();
    await expect(form.getByLabel("Nombre de la mesa")).toBeFocused();
    await page.keyboard.type("Mesa de alba");
    await form.getByLabel("Modo").selectOption("Cooperativo");
    await expect(form.getByLabel("Modo")).toHaveAccessibleDescription(/^Despejan el campo juntos/);
    await page.keyboard.press("Escape");
    await expect(form).toBeHidden();
    await opener.click();
    await expect(form.getByLabel("Nombre de la mesa")).toHaveValue("");
    await expect(form.getByLabel("Modo")).toHaveValue("territory");
    await page.keyboard.press("Escape");
    await expect(form).toBeHidden();
  });

  test("nothing closes a locked dialog, and once it is done the focus goes back", async () => {
    const opener = region("Diálogos").getByRole("button", { name: "Armar una mesa" });
    const form = dialog("Armar una mesa");
    await opener.click();
    await stopClock();
    await page.keyboard.press("Enter"); // sends the form
    await expect(form.getByRole("button", { name: "Crear mesa" })).toHaveAttribute("aria-busy", "true");
    for (let press = 0; press < 3; press += 1) await page.keyboard.press("Escape"); // the browser itself would close it at the second one
    await page.mouse.click(5, 5);
    await form.getByRole("button", { name: "Cerrar" }).click({ force: true });
    await expect(form).toBeVisible();
    await page.clock.runFor(700);
    await expect(form).toBeHidden();
    await expect(opener).toBeFocused();
    await page.clock.resume();
  });

  test("a toast leaves after five seconds, not counting those under the pointer", async () => {
    const copied = page.getByRole("status").filter({ hasText: "Enlace copiado" });
    await stopClock();
    await region("Tablero").getByRole("button", { name: "Copiar enlace" }).click();
    await expect(copied).toBeVisible();
    await page.clock.runFor(4900);
    await expect(copied).toBeVisible();
    await copied.hover();
    await page.clock.runFor(60_000);
    await expect(copied).toBeVisible();
    await page.mouse.move(5, 5);
    await page.clock.runFor(4900);
    await expect(copied).toBeVisible();
    await page.clock.runFor(200);
    await expect(copied).toBeHidden();
    await page.clock.resume();
  });

  test("closing a toast gives the focus back", async () => {
    const copy = region("Tablero").getByRole("button", { name: "Copiar enlace" });
    await copy.press("Enter");
    await closeToast().focus();
    await page.keyboard.press("Enter");
    await expect(closeToast()).toBeHidden();
    await expect(copy).toBeFocused();
  });

  test("an error that shows up is announced", async () => {
    const notices = region("Avisos");
    const enter = notices.getByRole("button", { name: "Entrar a una mesa llena" });
    await enter.click();
    await expect(notices.getByRole("alert").filter({ hasText: "La mesa ya está llena. Busca otra." })).toBeVisible();
    await expect(enter).toBeFocused();
  });

  test("the row of whoever is looking is marked in lists and tables", async () => {
    const own = [region("Los mejores").getByRole("listitem"), region("Clasificación").getByRole("row"), region("Mejores marcas").getByRole("row")];
    for (const rows of own) {
      const mine = rows.and(page.locator("[aria-current=true]"));
      await expect(mine).toHaveCount(1);
      await expect(mine).toContainText("alba (tú)");
    }
  });

  test("the header marks the current page and says when leaving failed", async () => {
    await expect(header().getByRole("navigation").getByRole("link", { name: "Botones" })).toHaveAttribute("aria-current", "page");
    const leave = header().getByRole("button", { name: "Salir" });
    await leave.click();
    await expect(header().getByRole("alert")).toHaveText("No se pudo cerrar la sesión. Inténtalo de nuevo.");
    await expect(leave).not.toHaveAttribute("aria-busy");
    await expect(leave).toBeFocused();
  });

  test("access says what is missing beside each field, and correcting one leaves the other", async () => {
    const form = await wayIn("Entrar");
    await form.getByRole("button", { name: "Entrar" }).click();
    const [user, password] = [form.getByLabel("Usuario"), form.getByLabel("Contraseña")];
    await expect(user).toBeFocused();
    await expect(user).toHaveAccessibleDescription("Escribe tu usuario.");
    await expect(password).toHaveAccessibleDescription("Escribe tu contraseña.");
    await page.keyboard.type("alba");
    await expect(user).not.toHaveAttribute("aria-invalid");
    await expect(password).toHaveAttribute("aria-invalid", "true");
  });

  test("access keeps what was typed when the server fails", async () => {
    const form = await wayIn("Entrar");
    await form.getByLabel("Usuario").fill("alba");
    await form.getByLabel("Contraseña").fill("secreto");
    await page.keyboard.press("Enter");
    await expect(form.getByRole("alert")).toHaveText("No se pudo conectar con el servidor. Inténtalo de nuevo.");
    await expect(form.getByLabel("Usuario")).toHaveValue("alba");
    await expect(form.getByLabel("Contraseña")).toHaveValue("secreto");
  });

  test("access takes the focus to the field the server rejected", async () => {
    const form = await wayIn("Crear cuenta");
    await form.getByLabel("Usuario").fill("alba");
    await form.getByLabel("Contraseña", { exact: true }).fill("secreto");
    await form.getByLabel("Repite la contraseña").fill("secreto");
    await page.keyboard.press("Enter");
    await expect(form.getByLabel("Usuario")).toHaveAccessibleDescription("Ese usuario ya existe. Elige otro.");
    await expect(form.getByLabel("Usuario")).toBeFocused();
  });
});

test.describe("on a phone", () => {
  test.beforeAll(({ browser }) => open(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }));
  test.afterAll(() => page.close());

  test("the menu holds the focus, and Escape gives it back", async () => {
    const opener = header().getByRole("button", { name: "Menú" });
    await opener.press("Enter");
    for (const name of ["Cerrar", "Botones", "Campos", "Listas", "Diálogos", "Salir", "Cerrar"]) {
      await page.keyboard.press("Tab");
      await expect(dialog("Menú").locator(":focus")).toHaveAccessibleName(name);
    }
    await page.keyboard.press("Escape");
    await expect(dialog("Menú")).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("choosing a page closes the menu", async () => {
    await header().getByRole("button", { name: "Menú" }).tap();
    await dialog("Menú").getByRole("link", { name: "Campos" }).tap();
    await expect(dialog("Menú")).toBeHidden();
    await expect(page).toHaveURL(/#campos$/);
  });

  test("the menu waits while leaving, says it there if it fails and closes when it works", async () => {
    await header().getByRole("button", { name: "Menú" }).tap();
    await stopClock();
    await dialog("Menú").getByRole("button", { name: "Salir" }).tap();
    await expect(dialog("Menú").getByRole("button", { name: "Salir" })).toHaveAttribute("aria-busy", "true");
    await page.keyboard.press("Escape");
    await expect(dialog("Menú")).toBeVisible();
    await page.clock.runFor(300);
    await expect(dialog("Menú").getByRole("alert")).toHaveText("No se pudo cerrar la sesión. Inténtalo de nuevo.");
    await dialog("Menú").getByRole("button", { name: "Salir" }).tap();
    await page.clock.runFor(300);
    await expect(dialog("Menú")).toBeHidden();
    await expect(header().getByRole("button", { name: "Menú" })).toBeFocused();
    await page.clock.resume();
  });

  test("a form in a dialog does not bring up the keyboard before it can be read", async () => {
    await region("Diálogos").getByRole("button", { name: "Armar una mesa" }).tap();
    await expect(dialog("Armar una mesa")).toBeFocused();
    await dialog("Armar una mesa").getByRole("button", { name: "Cerrar" }).tap();
    await expect(dialog("Armar una mesa")).toBeHidden();
  });

  test("a finger finds every control", async () => {
    // Links inside a sentence are as tall as their line.
    const missed = await sample().locator("a:not(p a), button, select, input:not([type=radio]), label:has(input)").evaluateAll(controls => controls.filter(control => {
      if (control.getClientRects().length === 0) return false;
      control.scrollIntoView({ block: "center", behavior: "instant" });
      const { left, top, width, height } = control.getBoundingClientRect();
      const finds = (x: number, y: number) => control.contains(document.elementFromPoint(left + width / 2 + x, top + height / 2 + y));
      return !(finds(0, -21) && finds(0, 21) && finds(-21, 0) && finds(21, 0));
    }).map(control => control.getAttribute("aria-label") ?? control.textContent));
    expect(missed).toEqual([]);
  });

  test("a table leaves out the columns that are too many", async () => {
    await expect(region("Clasificación").getByRole("columnheader")).toHaveText(["Lugar", "Nombre", "Rating", "Ganadas", "Perdidas"]);
    await expect(region("Mejores marcas").getByRole("columnheader")).toHaveText(["Lugar", "Nombre", "Tiempo"]);
  });

  test("a toast never covers the board, upright or sideways", async () => {
    expect(await coveredByToast()).toBe(0);
    await page.setViewportSize({ width: 844, height: 390 });
    expect(await coveredByToast()).toBe(0);
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test("everything fits on a 320 px screen, even a name of 32 letters", async () => {
    const width = () => sample().evaluate(element => element.clientWidth);
    await page.setViewportSize({ width: 320 + 390 - await width(), height: 700 }); // the layout may have margins of its own
    expect(await width()).toBe(320);
    const cut = await sample().evaluate(root => {
      const screen = root.getBoundingClientRect();
      return Array.from(root.querySelectorAll("*")).filter(element => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && (box.left < screen.left - 0.5 || box.right > screen.right + 0.5) && !element.closest(".sr-only");
      }).map(element => `${element.tagName} ${element.textContent?.slice(0, 40)}`);
    });
    expect(cut).toEqual([]);
  });
});
