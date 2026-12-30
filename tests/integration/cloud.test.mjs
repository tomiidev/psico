import {
  workspace,
  primary,
} from "../../src/infrastructure/mongodb/workspace.mjs";
import test from "node:test";
import qr from "qrcode";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import {
  installWebModel,
  migrateWeb,
  webModel,
} from "../../src/infrastructure/mongodb/web-model.mjs";
import {
  plan,
  tick,
  answer,
  sendOnce,
} from "../../src/infrastructure/mongodb/delivery.mjs";
import { chromium } from "playwright-core";
import access from "../../src/infrastructure/http/access.cjs";
import { setTimeout as delay } from "node:timers/promises";

test("Next + Mongo: acceso, ficha, agenda, encuesta móvil, revisión y cierre", async () => {
  const mongo = await MongoMemoryReplSet.create({
    instanceOpts: [{ launchTimeout: 60000 }],
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  let server, browser;
  try {
    const { account, password } = await access.enroll();
    const superuser = await access.enroll("superadmin");
    const origin = "http://127.0.0.1:3178";
    const env = {
      ...process.env,
      PULSO_ADMIN_ACCOUNT: Buffer.from(
        JSON.stringify(superuser.account),
      ).toString("base64url"),
      PULSO_ACCOUNT: Buffer.from(JSON.stringify(account)).toString("base64url"),
      PULSO_CLOUD: "1",
      VERCEL: "",
      PULSO_TOKEN_KEY: randomBytes(32).toString("base64url"),
      MONGODB_URI: mongo.getUri(),
      MONGODB_DB: "test_cloud",
      PULSO_SEND: "no",
      PULSO_URL: origin,
      CRON_SECRET: randomUUID(),
      RESEND_API_KEY: "",
    };
    const setup = new MongoClient(env.MONGODB_URI);
    try {
      const db = setup.db(env.MONGODB_DB);
      const old = setup.db("legacy");
      await old
        .collection("web_agenda")
        .insertOne({ _id: "main", rows: [], version: 9, next: 4 });
      await migrateWeb(old);
      await migrateWeb(old);
      assert.equal(
        (await workspace(old, primary).collection("web_agenda").findOne({}))
          .version,
        9,
      );
      await db.createCollection("web_charts");
      await installWebModel(db);
      await installWebModel(db);
      assert.equal(
        (await db.listCollections().toArray()).length,
        Object.keys(webModel).length,
      );
      await assert.rejects(
        db.collection("web_charts").insertOne({ _id: "invalid" }),
        { code: 121 },
      );
    } finally {
      await setup.close();
    }
    server = fork(
      "node_modules/next/dist/bin/next",
      ["start", "-H", "127.0.0.1", "-p", "3178"],
      { env },
    );
    for (let i = 0; i < 80; i++) {
      if (server.exitCode !== null) throw Error("Next no inició");
      if ((await fetch(origin + "/login").catch(() => null))?.ok) break;
      await delay(200);
    }
    browser = await chromium.launch({ channel: "msedge" });
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(origin);
    await page.waitForURL(origin + "/login");
    const api = page.request;
    const contact = (id) =>
      api.post(origin + "/contact", {
        headers: { Origin: origin },
        data: { id },
      });
    assert.equal((await contact("PAC-MISSING")).status(), 401);
    assert.equal((await api.get(origin + "/profiles")).status(), 401);
    assert.equal((await api.get(origin + "/cron")).status(), 401);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByLabel("Usuario").fill(account.username);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await page.waitForURL(origin + "/");
    assert.equal((await api.get(origin + "/admin/api")).status(), 401);
    await checkAdministration(browser, origin, superuser.password);
    const post = (path, data) =>
      api.post(origin + "/" + path, { headers: { Origin: origin }, data });
    async function write(path, data) {
      const res = await post(path, data);
      assert.equal(res.status(), 200, path);
      return res.json();
    }
    const body = {
      action: "create",
      requestId: randomUUID(),
      name: "Paciente Ficticio",
      phone: "",
      birth: "",
      email: "prueba@example.invalid",
    };
    const { id } = await write("profile", body);
    const response = await contact(id);
    assert.equal(response.status(), 200);
    assert.deepEqual(await response.json(), { email: body.email });
    assert.ok(Number(response.headers()["x-session-expires"]) > Date.now());
    assert.equal(response.headers()["cache-control"], "private, no-store");
    assert.equal((await contact("PAC-MISSING")).status(), 422);
    assert.deepEqual(await write("contact", { id }), { email: body.email });
    assert.equal((await write("profile", body)).id, id);
    const { num } = await write("profile", {
      id,
      action: "note",
      body: "Prueba",
      path: null,
      requestId: randomUUID(),
    });
    await write("profile", {
      id,
      action: "correct",
      note: num,
      reason: "test",
      body: "Corrección",
      version: 0,
    });
    await write("profile", {
      id,
      action: "document",
      title: "test.pdf",
      base64: Buffer.from("%PDF-test").toString("base64"),
    });
    assert.equal(
      await (await api.get(origin + "/file/" + id + "/1")).text(),
      "%PDF-test",
    );
    const cal = await write("calendar", {
      id,
      revision: 1,
      action: "create",
      minutes: 45,
      start: Math.ceil(Date.now() / 60000) * 60000 + 86400000,
      period: 0,
      count: 1,
    });
    assert.equal(cal.rows.length, 1);
    const { url, qr: image } = await write("invite", { id });
    assert.equal(image, await qr.toDataURL(url, { width: 240, margin: 2 }));
    assert.equal(new URL(url).pathname, "/encuesta");
    const phone = await browser.newPage({
      viewport: { width: 375, height: 740 },
    });
    phone.setDefaultTimeout(7000);
    await phone.goto(url);
    for (let i = 0; i < 9; i++)
      await phone.getByText("Ningún día", { exact: true }).click();

    await phone.getByText("Agregar rutinas", { exact: false }).click();
    for (const [key, time] of Object.entries({
      wake: "07:00",
      start: "08:30",
      meal: "13:00",
      bed: "23:30",
    })) {
      await phone.locator('[name="' + key + '"]').fill(time);
      await phone
        .locator('[name="' + key + 'Days"]')
        .selectOption(key === "bed" ? "3" : "6");
    }
    await phone.getByLabel("Siesta").selectOption("0");
    await phone.getByLabel("Actividad física").selectOption("4");
    await phone.getByText("Incluir en el resumen").click();
    await phone.getByText("Editar rutinas").click();
    assert.equal(await phone.locator('[name="bed"]').inputValue(), "23:30");
    await phone.getByText("Volver sin cambios").click();
    const invalid = await post("submit", {
      token: url.split("#")[1],
      answers: Array(9).fill(0),
      routine: { score: 100 },
    });
    assert.equal(invalid.status(), 422);
    await phone.locator(".submit").click();
    await phone.getByText("✓ Respuestas recibidas").waitFor();
    const token = url.split("#")[1];
    assert.equal(
      (await post("submit", { token, answers: Array(9).fill(1) })).status(),
      409,
    );
    const admin = new MongoClient(env.MONGODB_URI);
    try {
      const db = admin.db(env.MONGODB_DB);
      for (const tenantId of ["default", "other"]) {
        const { account, password } = await access.enroll("user-" + tenantId);
        const role = tenantId === "default" ? "clinician" : "owner";
        await db.collection("web_members").insertOne({
          _id: account.username,
          account,
          tenantId,
          professionalId: randomUUID(),
          active: true,
          role,
        });
        const ctx = await browser.newContext();
        const other = ctx.request;
        const headers = { Origin: origin };
        const login = await other.post(origin + "/login", {
          headers,
          form: { username: account.username, password },
          maxRedirects: 0,
        });
        assert.equal(login.status(), 303);
        assert.equal(
          (
            await other.get(origin + "/profiles", {
              headers: { "X-Pulso-Professional": primary.professionalId },
            })
          ).status(),
          401,
        );
        const read = async (path) =>
          (await other.get(origin + "/" + path)).json();
        assert.deepEqual(await read("profiles"), {});
        assert.deepEqual(await read("results"), {});
        assert.deepEqual((await read("calendar")).rows, []);
        assert.deepEqual((await read("tracking")).history, []);
        assert.equal(
          (await other.get(origin + "/file/" + id + "/1")).status(),
          404,
        );
        if (role === "owner")
          assert.deepEqual(
            (await read("team")).map((x) => x._id),
            [account.username],
          );
        else assert.equal((await other.get(origin + "/team")).status(), 403);
        for (const path of ["contact", "invite", "profile", "calendar"]) {
          const denied = await other.post(origin + "/" + path, {
            headers,
            data: { id, action: "archive", ...primary },
          });
          assert.equal(denied.status(), 422, path);
        }
        const created = await other.post(origin + "/profile", {
          headers,
          data: { ...body, ...primary },
        });
        assert.equal(created.status(), 200);
        const own = (await created.json()).id;
        assert.notEqual(own, id);
        assert.deepEqual(Object.keys(await read("profiles")), [own]);
        await db
          .collection("web_members")
          .updateOne({ _id: account.username }, { $set: { active: false } });
        assert.equal((await other.get(origin + "/profiles")).status(), 401);
        await ctx.close();
      }
      assert.deepEqual(
        Object.keys(await (await api.get(origin + "/profiles")).json()),
        [id],
      );
    } finally {
      await admin.close();
    }
    const history = new MongoClient(env.MONGODB_URI);
    try {
      await history
        .db(env.MONGODB_DB)
        .collection("web_invites")
        .insertMany(
          [35, 63, 91].map((days, i) => {
            const at = Date.now() - days * 86400000;
            return {
              _id: randomBytes(32).toString("hex"),
              id,
              tenantId: primary.tenantId,
              professionalId: primary.professionalId,
              kind: "Manual",
              created: at - 60000,
              expires: at + 60000,
              at,
              state: "Respondido",
              answers: Array(9).fill(i + 1),
              total: 9 * (i + 1),
              reviewed: { at: new Date(), by: "professional" },
            };
          }),
        );
    } finally {
      await history.close();
    }
    await page.reload();
    await page.getByRole("button", { name: /Por revisar · 1/ }).click();
    const trajectory = page.locator(".trajectorySummary");
    await trajectory.locator("summary").first().click();
    await page.locator(".survey summary").first().click();
    await page.locator(".survey .routineResponse").getByText("75%").waitFor();
    assert.equal(await trajectory.locator(".routineResponse").count(), 0);
    await page
      .locator(".survey .individualEvaluation[open] dl > div")
      .filter({ hasText: "Siesta" })
      .getByText("0/7 días")
      .waitFor();
    for (const [weeks, scores] of [
      [4, ["0"]],
      [8, ["9", "0"]],
      [12, ["18", "9", "0"]],
    ]) {
      await trajectory.getByLabel("Período").selectOption(String(weeks));
      assert.deepEqual(
        await trajectory.locator("tbody td:nth-child(2)").allTextContents(),
        scores,
      );
      assert.equal(
        await trajectory.locator("circle").count(),
        scores.length + 1,
      );
      assert.deepEqual(
        await trajectory.locator(".legend b").allTextContents(),
        ["0", "75%"],
      );
    }
    await page
      .getByRole("button", { name: "Seguimiento", exact: true })
      .click();
    await page.locator(".survey summary").first().click();
    await page.locator(".survey .routineResponse").getByText("75%").waitFor();
    assert.equal(await page.locator(".survey + .routineResponse").count(), 0);
    await page.getByRole("button", { name: "Resumen", exact: true }).click();
    await page.getByText("Marcar revisado").click();
    await page.getByRole("button", { name: /Por revisar · 0/ }).waitFor();
    await write("plan", {
      id,
      email: body.email,
      active: true,
      due: Date.now(),
      period: 7,
      remind: true,
    });
    const snapshot = await (await api.get(origin + "/tracking")).json();
    assert.equal(snapshot.live, false);
    const simulated = snapshot.history
      .find((r) => r.kind === "Simulación")
      .url.split("#")[1];
    const replies = await Promise.all(
      [0, 1].map(() =>
        post("submit", { token: simulated, answers: Array(9).fill(0) }),
      ),
    );
    assert.deepEqual(replies.map((r) => r.status()).sort(), [201, 409]);
    assert.equal(
      (
        await api.get(origin + "/cron", {
          headers: { Authorization: "Bearer " + env.CRON_SECRET },
        })
      ).status(),
      200,
    );
    await page.reload();
    await page.getByRole("button", { name: /Por revisar · 1/ }).waitFor();
    await page.getByText("Cerrar sesión").click();
    await page.waitForURL(origin + "/login");
    assert.equal((await api.get(origin + "/profiles")).status(), 401);
    await checkDelivery(env, id, body.email);
  } finally {
    await browser?.close();
    if (server && server.exitCode === null) {
      const done = once(server, "exit");
      server.kill();
      await done;
    }
    await mongo.stop();
  }
});

async function checkDelivery(env, id, email) {
  const client = new MongoClient(env.MONGODB_URI);
  const db = workspace(client.db(env.MONGODB_DB), primary);
  const calls = [],
    original = globalThis.fetch;
  const settings = {
    PULSO_TOKEN_KEY: env.PULSO_TOKEN_KEY,
    PULSO_URL: "https://example.invalid",
    PULSO_SEND: "yes",
    RESEND_API_KEY: "fake",
    SMTP_FROM: "from@example.invalid",
  };
  const before = Object.fromEntries(
    Object.keys(settings).map((k) => [k, process.env[k]]),
  );
  Object.assign(process.env, settings);
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts });
    if (calls.length === 5)
      return Response.json(
        { message: "The private.example domain is not verified" },
        { status: 403 },
      );
    return new Response(null, { status: calls.length === 3 ? 422 : 200 });
  };
  try {
    const data = {
      id,
      email,
      due: Date.now(),
      period: 7,
      active: true,
      remind: true,
    };
    assert.equal(await plan(db, data), undefined);
    assert.equal(calls.length, 0);
    await plan(db, { ...data, confirmLive: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.resend.com/emails");
    const first = JSON.parse(calls[0].opts.body);
    assert.deepEqual(first.to, [email]);
    const key = first.text.match(/encuesta#([\w-]+)/)[1];
    assert.equal(
      await answer(client.db(env.MONGODB_DB), key, null, false),
      200,
    );
    const invites = db.collection("web_invites");
    await invites.updateOne(
      { id, kind: "Email" },
      { $set: { remindAt: Date.now() - 1 } },
    );
    await Promise.all([tick(db), tick(db)]);
    assert.equal(calls.length, 2);
    assert.ok(JSON.parse(calls[1].opts.body).text.includes(key));
    await plan(db, { ...data, active: false });
    assert.equal(
      await answer(client.db(env.MONGODB_DB), key, null, false),
      410,
    );
    await plan(db, { ...data, confirmLive: true });
    assert.ok(await invites.findOne({ id, state: "Error de envío" }));
    const charts = db.collection("web_charts");
    const beforeOnce = await charts.findOne({ _id: id });
    const once = { id, email: "once@example.invalid" };
    assert.equal(await sendOnce(db, once), undefined);
    assert.equal(
      (await sendOnce(db, { ...once, confirmLive: true })).state,
      "Pendiente",
    );
    assert.equal(calls.length, 4);
    assert.deepEqual(JSON.parse(calls[3].opts.body).to, [once.email]);
    const afterOnce = await charts.findOne({ _id: id });
    assert.deepEqual(afterOnce.plan, beforeOnce.plan);
    assert.equal(afterOnce.email, beforeOnce.email);
    const failed = await sendOnce(db, { ...once, confirmLive: true });
    assert.equal(failed.state, "Error de envío");
    assert.match(failed.reason, /403.*SMTP_FROM/);
    assert.doesNotMatch(failed.reason, /private.example/);
    assert.equal(
      (await invites.findOne({ id, kind: "Correo único" })).remindAt,
      undefined,
    );
  } finally {
    globalThis.fetch = original;
    for (const [k, v] of Object.entries(before)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await client.close();
  }
}

async function checkAdministration(browser, origin, password) {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const button = (name) => page.getByRole("button", { name });
  const api = page.request,
    endpoint = origin + "/admin/api";
  const post = (data) =>
    api.post(endpoint, { data, headers: { Origin: origin } });
  await page.goto(origin + "/admin");
  await page.getByLabel("Usuario").fill("superadmin");
  await page.getByLabel("Contraseña").fill(password);
  await button("Iniciar sesión").click();
  await button(/^Planes/).click();
  await button(/Nuevo plan/).click();
  await page.getByLabel("Nombre del plan").fill("Equipo");
  await page.getByLabel("Precio mensual").fill("1500");
  await button("Guardar").click();
  await page.getByRole("cell", { name: "Equipo", exact: true }).waitFor();
  await button(/^Consultorios/).click();
  await button(/Nuevo consultorio/).click();
  await page.getByLabel("Nombre del consultorio").fill("Centro Sur");
  await page.getByLabel("Usuario titular").fill("sur");
  await page.locator('select[name="planId"]').selectOption({ index: 1 });
  await button("Guardar").click();
  const secret = await page.getByLabel("Contraseña").inputValue();
  await button("Cerrar")
    .filter({ hasText: /^Cerrar$/ })
    .click();
  await page.getByText("Centro Sur", { exact: false }).first().waitFor();
  const snapshot = async () => (await api.get(endpoint)).json();
  const d = await snapshot();
  assert.ok(!JSON.stringify(d).includes("hash"));
  assert.equal((await api.get(origin + "/profiles")).status(), 401);
  const t = d.tenants.find((row) => row.name === "Centro Sur");
  assert.equal(t.planId, d.plans[0]._id);
  const tenantId = t._id;
  const add = await post({ action: "add", tenantId, username: "colega" });
  assert.equal(add.status(), 200);
  const member = (await snapshot()).members.find((m) => m._id === "colega");
  assert.equal(
    (
      await post({
        action: "toggle",
        id: member.professionalId,
        tenantId,
        active: false,
      })
    ).status(),
    200,
  );
  assert.equal(
    (await snapshot()).members.find((m) => m._id === "colega").active,
    false,
  );
  const context = await browser.newContext();
  const login = () =>
    context.request.post(origin + "/login", {
      headers: { Origin: origin },
      form: { username: "sur", password: secret },
      maxRedirects: 0,
    });
  assert.equal((await login()).status(), 303);
  const change = (status) =>
    post({ ...t, action: "subscription", tenantId, status });
  assert.equal((await change("suspended")).status(), 200);
  assert.equal((await context.request.get(origin + "/profiles")).status(), 401);
  assert.equal((await login()).status(), 401);
  assert.equal((await change("active")).status(), 200);
  assert.equal((await login()).status(), 303);
  await context.close();
  await page.reload();
  await button("Cerrar sesión").waitFor();
  await page.setViewportSize({ width: 375, height: 800 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  await button("Cerrar sesión").click();
  await button("Iniciar sesión").waitFor();
  assert.equal((await api.get(endpoint)).status(), 401);
  await page.close();
}
