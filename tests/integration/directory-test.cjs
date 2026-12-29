const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
async function run() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (
        /^\/(app|calendar|tracking|profile|live|data|questions)\.js$/.test(
          new URL(r.url()).pathname,
        )
      )
        errors.push(r.url());
    });
    page.setDefaultTimeout(5000);
    await page.goto(process.env.PULSO_NEXT_TEST);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await page.waitForSelector(".profile");
    assert.equal(await page.locator(".profile").count(), 6);
    assert.equal(
      await page
        .locator("header")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(25, 51, 66)",
    );
    await click("Lista");
    await page.fill("#lookup", "lucia");
    assert.equal(await page.locator("#cards.compact .profile").count(), 1);
    await click("Lucía Pereira");
    await page.selectOption('[aria-label="Período"]', "12");
    assert.equal(await page.locator("svg.chart circle").count(), 24);
    await click("＋ Nueva nota");
    await page.fill("#body", "Mi borrador");
    await click("Cerrar");
    await click("Pacientes");
    await page.click("#filter2");
    assert.equal(await page.locator(".profile").count(), 1);
    await click("Continuar nota");
    assert.equal(await page.inputValue("#body"), "Mi borrador");
    await click("Cerrar");
    await click("Por revisar · 3");
    await click("Marcar revisado");
    await click("Por revisar · 2");
    await click("Marcar revisado");
    await click("Marcar revisado");
    await page.getByText("Sin cambios pendientes.").waitFor();
    await page.route("**/profiles", (route) =>
      route.fulfill({
        json: { "PAC-TEST": { notes: [] }, "PAC-014": { name: null } },
      }),
    );
    await page.reload();
    await page
      .getByRole("button", { name: "Lucía Pereira", exact: true })
      .waitFor();
    await page.fill("#lookup", "PAC-TEST");
    assert.equal(await page.locator(".profile .portrait").innerText(), "—");
    await click("PAC-TEST");
    await click("Datos personales");
    assert.equal(await page.locator("input[name=name]").inputValue(), "");
    await click("Pacientes");
    await click("＋ Nuevo paciente");
    await page.fill("dialog input[name=name]", "Otra ficha");
    await click("Cerrar");
    console.log("OK ficha sin nombre y nombre de directorio conservado");
    await page.setViewportSize({ width: 375, height: 740 });
    await click("Abrir menú");
    await page.keyboard.press("Escape");
    await click("Abrir menú");
    await click("Cerrar sesión");
    await page.waitForURL("**/login");
    await click("Entrar a la demo");
    await page.getByRole("button", { name: "Abrir menú" }).waitFor();
    assert.deepEqual(errors, []);
    console.log("OK directorio, diseño, gráficos, borrador y revisión");
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
