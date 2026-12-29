const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
process.env.PULSO_TEST = "1";
process.env.PORT = "4891";
if (!process.env.PULSO_NEXT_TEST) throw Error("Usar npm run test:panel");
(async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 980 },
    });
    page.setDefaultTimeout(4000);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await page.goto(process.env.PULSO_NEXT_TEST || "http://127.0.0.1:4891");
    await click("Lucía Pereira");
    await click("Mapa de relaciones");
    for (const [day, a, b] of [
      ["01", "Jornada extendida", "Cansancio"],
      ["01", "Cansancio", "Pausa"],
      ["04", "Pausa", "Descanso"],
      ["06", "Lectura", "descanso"],
    ]) {
      await page.click(".relations .link");
      await page.fill("#body", a + " y " + b);
      await page.click("dialog .primary");
      await page.fill("#noteDay", "2026-12-" + day);
      await page.fill("#first", a);
      await page.fill("#last", b);
      await page.click("dialog .primary");
      await page.waitForSelector("dialog", { state: "hidden" });
      await click("Mapa de relaciones");
    }
    await page.reload();
    await click("Lucía Pereira");
    await click("Mapa de relaciones");
    const count = (s) => page.locator(s).count();
    assert.equal(await count("tbody .trace"), 4);
    assert.equal(await count("thead .trace"), 4);
    await page.locator("tbody .trace").filter({ hasText: "Cansancio" }).click();
    assert.equal(await count(".source:visible"), 3);
    await page.locator("thead .trace").first().click();
    assert.equal(await count(".source:visible"), 2);
    await page.click("#resetMap");
    await page.locator(".relations").screenshot({
      path: process.env.PULSO_NEXT_TEST
        ? undefined
        : __dirname + "/../../docs/screenshots/mapa-temporal.png",
    });
    await page.selectOption("#period", "custom");
    await page.fill("#mapFrom", "2026-12-04");
    await page.fill("#mapTo", "2026-12-06");
    assert.equal(await count("tbody .trace"), 1);
    assert.equal(await count(".source"), 2);
    await page.fill("#mapTo", "2026-12-01");
    await page.click(".blankMap button");
    for (const width of [850, 375, 320]) {
      await page.setViewportSize({ width, height: 820 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
    }
    await click("Comparar períodos");
    assert.equal(await count(".source"), 5);
    await click("← Volver al mapa");
    await click("Ver ejemplo ficticio");
    assert.equal(await count(".connection"), 3);
    assert.equal(await count(".source"), 8);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.setViewportSize({ width: 1360, height: 980 });
    await page.click("#layoutReset");
    const widths = await page
      .locator("#network g > path")
      .evaluateAll((lines) =>
        lines.map((l) => Number(l.getAttribute("stroke-width"))),
      );
    assert(widths[1] > widths[2] && widths[2] > widths[3]);
    assert.equal(await count("#network [stroke-dasharray]"), 2);
    assert.equal(await count(".vertex"), 5);
    const hub = page.locator(".vertex").filter({ hasText: "Acostarse tarde" });
    await hub.click();
    assert.equal(await count(".source:visible"), 5);
    assert.equal(await count(".connection:not(.dimmed)"), 2);
    await click("Ver 5 notas ↓");
    assert.equal(await count(".source .entry:visible"), 5);
    await click("Ver 5 notas ↓");
    assert.equal(await count(".source .entry:visible"), 5);
    await page.click("#resetMap");
    const box = await hub.boundingBox();
    await page.mouse.move(box.x + 40, box.y + 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 65, box.y + 8, { steps: 5 });
    await page.mouse.up();
    assert((await hub.boundingBox()).x > box.x + 20);
    await page.click("#layoutReset");
    await page.locator(".connectionMap").screenshot({
      path: process.env.PULSO_NEXT_TEST
        ? undefined
        : __dirname + "/../../docs/screenshots/conexiones.png",
    });
    await page.locator(".relations").screenshot({
      path: process.env.PULSO_NEXT_TEST
        ? undefined
        : __dirname + "/../../docs/screenshots/comparacion.png",
    });
    await page.locator(".connection").nth(1).click();
    assert.equal(await count(".source:visible"), 3);
    await page.selectOption("#patternType", "single");
    assert.equal(await count(".pattern"), 5);
    await page.fill("#bStart", "2026-11-24");
    assert.equal(await count("#comparison .notice"), 1);
    await page.fill("#bEnd", "2027-02-01");
    await page.fill("#bStart", "2027-01-01");
    assert.equal(await count(".pattern"), 0);
    await click("← Volver al mapa");
    assert.equal(await count(".source"), 5);
    console.log("OK");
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
