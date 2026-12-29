const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
process.env.PORT = "4883";
process.env.PULSO_TEST = "1";
if (!process.env.PULSO_NEXT_TEST) throw Error("Usar npm run test:panel");
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    page.setDefaultTimeout(4000);
    page.on("pageerror", (e) => console.error(e));
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const field = (name) => page.locator('[name="' + name + '"]');
    await page.goto(process.env.PULSO_NEXT_TEST || "http://127.0.0.1:4883");
    const lookup = (id) =>
      page.request.post(process.env.PULSO_NEXT_TEST + "/contact", {
        data: { id },
      });
    const sample = await lookup("PAC-014");
    assert.equal(sample.status(), 200);
    assert.deepEqual(await sample.json(), { email: "" });
    assert.equal(sample.headers()["cache-control"], "no-store");
    const missing = await lookup("PAC-MISSING");
    assert.equal(missing.status(), 400);
    assert.deepEqual(await missing.json(), {});
    await click("＋ Nuevo paciente");
    await field("name").fill("Andrea Prueba");
    await click("Crear y escribir nota");
    const confirmation = page.locator("dialog .notification.success", {
      hasText: "Ficha creada",
    });
    await confirmation.waitFor();
    const shown = Date.now();
    const box = await confirmation.boundingBox();
    assert(Math.abs(box.x + box.width - 1424) < 2);
    assert(Math.abs(box.y + box.height - 944) < 2);
    await confirmation.waitFor({ state: "hidden", timeout: 2800 });
    assert(Date.now() - shown > 1600);
    await page.locator("#body").fill("Nota exclusiva de Andrea");
    await click("Revisar evolución →");
    await click("Confirmar evolución");
    await page.getByText("Nota exclusiva de Andrea", { exact: true }).waitFor();
    await click("Historia clínica");
    await field("reason").fill("Consulta inicial");
    await click("Datos personales");
    await field("phone").fill("123");
    await click("Guardar cambios");
    assert.equal(await field("phone").getAttribute("aria-invalid"), "true");
    await field("phone").fill("099 123 456");
    await click("Guardar cambios");
    await page.getByText("Cambios guardados").first().waitFor();
    await click("Historia clínica");
    assert.equal(await field("reason").inputValue(), "Consulta inicial");
    await field("next").fill("Revisar rutinas");
    await click("Guardar cambios");
    await page
      .locator(".clinical [role=alert]:empty")
      .waitFor({ state: "attached" });
    await click("Seguimiento");
    await click("Programar correo");
    await page.locator("#address").fill("andrea@example.invalid");
    await click("Enviar ahora y programar");
    await page.getByText("Abrir formulario", { exact: true }).waitFor();
    await click("Mapa de relaciones");
    await click("Documentos");
    await page.locator("input[type=file]").setInputFiles({
      name: "ejemplo.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 demo"),
    });
    const url = await page.getByText("Descargar").getAttribute("href");
    assert.equal(
      (await page.request.get(new URL(url, page.url()).href)).status(),
      200,
    );
    assert.equal(
      (
        await page.request.get(
          new URL(url.replace(/PAC-[A-Z0-9]+/, "PAC-014"), page.url()).href,
        )
      ).status(),
      404,
    );
    await page.reload();
    await click("Andrea Prueba");
    await page.getByText("Revisar rutinas", { exact: true }).waitFor();
    await click("Datos personales");
    assert.equal(await field("phone").inputValue(), "099 123 456");
    await click("Evoluciones");
    await page.getByText("Nota exclusiva de Andrea", { exact: true }).waitFor();
    await click("Documentos");
    await page.getByText("Descargar").waitFor();
    await page.locator(".patient").first().click();
    await page.screenshot({
      path: process.env.PULSO_NEXT_TEST
        ? undefined
        : __dirname + "/../../docs/screenshots/ficha.png",
    });
    await page.setViewportSize({ width: 375, height: 800 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log(
      "OK alta, nota, historia, borrador, seguimiento, documentos, persistencia y móvil",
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
