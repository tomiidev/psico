const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
process.env.PORT = "4884";
process.env.PULSO_TEST = "1";
if (!process.env.PULSO_NEXT_TEST) throw Error("Usar npm run test:panel");
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
    });
    page.setDefaultTimeout(4000);
    page.on("pageerror", (e) => console.error(e));
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await page.goto(process.env.PULSO_NEXT_TEST || "http://127.0.0.1:4884");
    await click("Lucía Pereira");
    await click("＋ Agendar sesión");
    const count = page.locator("#count");
    assert(await count.isVisible());
    assert(await count.isDisabled());
    assert.equal(await count.inputValue(), "1");
    await page.selectOption("#repeat", "7");
    assert.equal(await count.inputValue(), "4");
    await count.fill("3");
    await page.selectOption("#repeat", "0");
    assert.equal(await count.inputValue(), "1");
    assert(await count.isDisabled());
    const date = new Date(Date.now() + 14 * 86400000)
      .toISOString()
      .slice(0, 10);
    await page.fill("#sessionDate", date);
    await page.fill("#sessionTime", "12:00");
    await page.selectOption("#repeat", "7");
    assert.equal(await count.inputValue(), "3");
    await click("Confirmar reserva");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await click("Agenda");
    await page.screenshot({
      path: process.env.PULSO_NEXT_TEST
        ? undefined
        : __dirname + "/../../docs/screenshots/agenda.png",
      fullPage: true,
    });
    await page.fill("[type=date]", date);
    await click("Reagendar");
    await page.fill("#sessionTime", "13:30");
    await click("Guardar cambio");
    await page.getByText("13:30", { exact: false }).first().waitFor();
    await click("Cancelar");
    await click("Confirmar cancelación");
    await click("Deshacer");
    await page.locator(".visit").waitFor();
    await page.reload();
    await click("Agenda");
    await page.fill("[type=date]", date);
    assert((await page.locator(".timebox").textContent()).includes("13:30"));
    await page.setViewportSize({ width: 375, height: 800 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log(
      "OK agendar desde ficha, reprogramar, cancelar, deshacer, recargar, móvil",
    );
  } finally {
    await browser.close();
  }
})().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
