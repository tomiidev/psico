const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const url = process.env.PULSO_NEXT_TEST;
if (!url) throw Error("Usar npm run test:panel");

(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    // Node verifies the temporary certificate separately. Edge has its own trust store.
    const page = await browser.newPage({ ignoreHTTPSErrors: true });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const { password, account } = JSON.parse(process.env.PULSO_CREDENTIALS);
    const denied = async (cookie = "") => {
      for (const route of [
        "profiles",
        "calendar",
        "file/PAC-ABC/1",
        "profile",
      ]) {
        const response = await fetch(url + "/" + route, {
          method: route === "profile" ? "POST" : "GET",
          headers: { cookie, origin: url },
        });
        assert.equal(response.status, 401, route);
      }
    };
    await denied();
    await page.goto(url);
    assert.equal(page.url(), url + "/login");
    await page.getByLabel("Contraseña").fill(password);
    await page.getByLabel("Usuario").fill(account.username);
    const navigation = page.waitForNavigation();
    await click("Iniciar sesión");
    const response = await navigation;
    assert.doesNotMatch(await response.text(), /PAC-014|Lucía Pereira/);
    await page.getByText("Todavía no hay pacientes").waitFor();
    const restricted = await page.request.post(url + "/contact", {
      headers: { Origin: url },
      data: { id: "PAC-MISSING" },
    });
    assert.equal(restricted.status(), 404);
    assert.deepEqual(await restricted.json(), {});
    assert.equal(restricted.headers()["cache-control"], "no-store");
    assert.ok(Number(restricted.headers()["x-session-expires"]) > Date.now());
    assert.doesNotMatch(
      await page.innerText("body"),
      /Seguimientos|Por revisar/,
    );
    await click("Agenda");
    const { today, ymd } = await import("../../src/domain/calendar.mjs");
    assert.equal(
      await page.locator("input[type=date]").first().inputValue(),
      ymd(today()),
    );
    await click("Pacientes");
    await click("＋ Nuevo paciente");
    await page.locator('[name="name"]').fill("Ficha de prueba");
    await click("Crear y escribir nota");
    await page.locator("#body").waitFor();
    assert.doesNotMatch(
      await page.innerText("body"),
      /dictado de ejemplo|seguimiento/i,
    );
    const text = "Evolución de prueba después de una interrupción";
    await page.locator("#body").fill(text);
    await page.getByText("Borrador guardado", { exact: true }).waitFor();
    await page.reload();
    await click("Continuar nota");
    assert.equal(await page.locator("#body").inputValue(), text);
    await click("Revisar evolución →");
    // Simulate losing the response after SQLite committed the note.
    await page.route(
      "**/profile",
      async (route) => {
        const result = await route.fetch();
        assert.equal(result.status(), 200);
        await route.abort("connectionreset");
      },
      { times: 1 },
    );
    await click("Confirmar evolución");
    await page
      .getByText("Tu borrador sigue disponible.", { exact: false })
      .waitFor();
    assert.equal(await page.locator("#body").inputValue(), text);
    await click("Confirmar evolución");
    await page.getByText(text, { exact: true }).waitFor();
    await click("Historia clínica");
    await page.locator('[name="reason"]').fill("Motivo de prueba");
    await click("Guardar cambios");
    await page.getByText("Cambios guardados").first().waitFor();
    await click("＋ Agendar sesión");
    const date = ymd(today() + 14 * 86400000);
    await page.fill("#sessionDate", date);
    await page.fill("#sessionTime", "12:00");
    await click("Confirmar reserva");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await click("Documentos");
    const pdf = Buffer.from("%PDF-1.4 prueba");
    await page.locator("input[type=file]").setInputFiles({
      name: "ficha.pdf",
      mimeType: "application/pdf",
      buffer: pdf,
    });
    await page.getByText("Descargar").waitFor();
    await page.reload();
    await click("Ficha de prueba");
    await click("Evoluciones");
    await page.getByText(text, { exact: true }).waitFor();
    assert.equal(await page.getByText(text, { exact: true }).count(), 1);
    await page.setViewportSize({ width: 375, height: 812 });
    const fits = async () =>
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        page.url(),
      );
    await fits();
    await click("Corregir evolución");
    await page.locator("textarea[name=body]").fill("Versión corregida");
    await page.locator("input[name=reason]").fill("Aclaración de prueba");
    await click("Guardar corrección");
    await page
      .getByText("Versión corregida", { exact: true })
      .first()
      .waitFor();
    await page.reload();
    await fits();
    await click("Ficha de prueba");
    await click("Evoluciones");
    await page.getByText(/Ver historial/).click();
    await page.getByText(text, { exact: true }).waitFor();
    await page.getByText(/Motivo: Aclaración de prueba/).waitFor();
    await fits();
    await click("Historia clínica");
    assert.equal(
      await page.locator('[name="reason"]').inputValue(),
      "Motivo de prueba",
    );
    await click("Documentos");
    const file = await page.getByText("Descargar").getAttribute("href");
    assert.deepEqual(await (await page.request.get(url + file)).body(), pdf);
    await click("Abrir menú");
    await click("Agenda");
    await page.fill("input[type=date]", date);
    await page.locator(".visit").waitFor();
    await fits();
    assert.match(
      await page.locator(".visit").first().innerText(),
      /Ficha de prueba/,
    );
    console.log(
      "OK ficha, reintento de evolución, historia, PDF y cita después de recargar",
    );
    await click("Abrir menú");
    await click("Pacientes");
    await click("＋ Nuevo paciente");
    await page.locator('[name="name"]').fill("Segunda ficha");
    await click("Crear ficha");
    await click("Datos personales");
    await page.locator("[name=phone]").fill("099123456");
    await page.getByText("Borrador guardado", { exact: true }).waitFor();
    await click("Archivar paciente");
    const archive = page.getByRole("dialog", { name: "¿Archivar paciente?" });
    await archive.getByText("Segunda ficha", { exact: true }).waitFor();
    assert.equal(await page.locator("dialog :focus").innerText(), "Cancelar");
    await fits();
    await page.keyboard.press("Escape");
    await archive.waitFor({ state: "hidden" });
    await click("Archivar paciente");
    await archive.getByRole("button", { name: "Cancelar" }).click();
    await archive.waitFor({ state: "hidden" });
    await click("Archivar paciente");
    await archive.getByRole("button", { name: "Archivar ficha" }).click();
    await page.getByText("Ficha archivada", { exact: true }).waitFor();
    await page.reload();
    await page.getByText("Mis pacientes").waitFor();
    assert.equal(await page.getByText("Segunda ficha").count(), 0);
    await page.locator("#filter3").click();
    await click("Reactivar ficha");
    await page.locator("#filter0").click();
    await click("Segunda ficha");
    await click("Datos personales");
    assert.equal(await page.locator("[name=phone]").inputValue(), "099123456");
    await click("Guardar cambios");
    await page.getByText("Cambios guardados").first().waitFor();
    console.log(
      "OK recuperación, corrección con original, archivo y reactivación a 375 px",
    );
    assert.deepEqual(errors, []);
    for (const route of [
      "agenda-demo",
      "tracking",
      "results",
      "patient.html",
      "patient.js",
      "mobile.css",
    ])
      assert.equal(
        (await page.request.get(url + "/" + route)).status(),
        404,
        route,
      );
    for (const route of [
      "check",
      "submit",
      "contact",
      "plan",
      "invite",
      "calendar",
    ])
      assert.equal(
        (
          await page.request.post(url + "/" + route, {
            headers: { Origin: url },
            data: { id: "PAC-014" },
          })
        ).status(),
        404,
        route,
      );
    const cookie = (await page.context().cookies()).find(
      (c) => c.name === "pulso_session",
    );
    assert.ok(cookie.secure && cookie.httpOnly && cookie.sameSite === "Strict");
    assert.equal(
      (
        await page.request.post(url + "/profile", {
          headers: { Origin: "https://example.invalid" },
        })
      ).status(),
      403,
    );
    await page.goto(url);
    await click("Abrir menú");
    const logout = page.getByRole("button", { name: "Cerrar sesión" });
    assert.equal(
      await logout.evaluate((button) => getComputedStyle(button).color),
      "rgb(25, 51, 66)",
    );
    await click("Cerrar sesión");
    await page.waitForURL(url + "/login");
    await page.getByLabel("Contraseña").waitFor();
    await page.getByRole("button", { name: "Iniciar sesión" }).waitFor();
    await denied("pulso_session=" + cookie.value);
    console.log("OK acceso profesional, producción aislada y sesión revocada");
  } finally {
    await browser.close();
  }
})();
