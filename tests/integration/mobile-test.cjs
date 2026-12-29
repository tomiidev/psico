const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  process.env.PULSO_TEST = "1";
  process.env.PORT = "4873";
  if (!process.env.PULSO_NEXT_TEST) throw Error("Usar npm run test:panel");
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const panel = await browser.newPage();
    const phone = await browser.newPage({
      viewport: { width: 360, height: 740 },
      isMobile: true,
      hasTouch: true,
    });
    for (const page of [panel, phone]) {
      page.setDefaultTimeout(5500);
      page.on("pageerror", (e) => console.error(e));
    }
    await panel.goto(process.env.PULSO_NEXT_TEST || "http://127.0.0.1:4873");
    await panel.screenshot({
      path: process.env.PULSO_NEXT_TEST
        ? undefined
        : __dirname + "/../../docs/screenshots/pacientes.png",
      fullPage: true,
    });
    await panel.locator("#lookup").fill("lucia");
    await panel.locator(".profile").first().waitFor();
    assert.equal(await panel.locator(".profile").count(), 1);
    await panel.getByText("Lucía Pereira", { exact: true }).click();
    const qr = panel.getByRole("button", {
      name: "Nueva evaluación presencial (QR)",
    });
    await qr.click();
    const url = await panel.locator("dialog a").getAttribute("href");
    await phone.goto(url);
    await phone.getByText("Pregunta 1 de 9").waitFor();
    await phone.screenshot({
      path: process.env.PULSO_NEXT_TEST
        ? undefined
        : __dirname + "/../../docs/screenshots/vista-movil.png",
      fullPage: true,
    });
    for (let i = 0; i < 9; i++)
      await phone.getByText("Varios días", { exact: true }).tap();
    await phone.locator(".review").first().tap();
    await phone.getByText("Ningún día", { exact: true }).tap();
    await phone.locator(".submit").tap();
    await phone.getByText("✓ Respuestas recibidas").waitFor();
    await panel
      .locator("#receipt")
      .getByText("✓ Respuestas recibidas")
      .waitFor();
    await panel.locator("dialog button").click();
    assert.equal(await panel.locator(".legend b").first().textContent(), "8");
    await panel.getByText("Martín Silva", { exact: false }).first().click();
    assert.equal(await panel.locator(".legend b").first().textContent(), "6");
    await phone.reload();
    await phone.getByText("Este enlace ya fue utilizado").waitFor();
    await panel.getByText("Seguimientos", { exact: true }).click();
    await panel.getByText("Programar", { exact: true }).first().click();
    await panel.locator("#address").fill("prueba@example.invalid");
    await panel.getByText("Enviar ahora y programar").click();
    const link = panel.getByText("Abrir formulario ↗");
    await link.waitFor();
    await phone.goto("about:blank");
    await phone.goto(await link.getAttribute("href"));
    for (let i = 0; i < 9; i++)
      await phone.getByText("Ningún día", { exact: true }).tap();
    await phone.locator(".submit").tap();
    await phone.getByText("✓ Respuestas recibidas").waitFor();
    await link.waitFor({ state: "detached" });
    await panel
      .getByRole("button", { name: "Lucía Pereira", exact: true })
      .click();
    await panel.locator(".legend b").first().waitFor();
    assert.equal(await panel.locator(".legend b").first().textContent(), "0");
    assert.equal(await panel.locator("svg.chart circle").count(), 2);
    await panel
      .getByRole("button", { name: "Seguimiento", exact: true })
      .click();
    const summary = panel.locator(".survey > p").first();
    await summary.getByText("0/27", { exact: true }).waitFor();
    assert.match(
      await summary.innerText(),
      /Próximo envío por correo.*Cada 14 días/s,
    );
    let issued = 0;
    panel.on("request", (req) => {
      if (new URL(req.url()).pathname === "/invite") issued++;
    });
    await qr.click();
    await panel.getByText("Ya respondió hoy.").waitFor();
    await panel.getByRole("dialog").getByText("Cancelar").click();
    assert.equal(issued, 0);
    await qr.click();
    await panel.getByText("Generar otro QR").click();
    await panel.locator("dialog img").waitFor();
    assert.equal(issued, 1);
    console.log(
      "OK móvil, edición, sincronización, aislamiento y enlace usado",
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
