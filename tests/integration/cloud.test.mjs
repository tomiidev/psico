import test from "node:test";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { installWebModel } from "../../src/infrastructure/mongodb/web-model.mjs";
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
    const origin = "http://127.0.0.1:3178";
    const env = {
      ...process.env,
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
      await db.createCollection("web_charts");
      await installWebModel(db);
      await installWebModel(db);
      assert.equal((await db.listCollections().toArray()).length, 8);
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
    assert.equal((await api.get(origin + "/profiles")).status(), 401);
    assert.equal((await api.get(origin + "/cron")).status(), 401);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByLabel("Usuario").fill(account.username);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await page.waitForURL(origin + "/");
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
    const { url } = await write("invite", { id });
    const phone = await browser.newPage({
      viewport: { width: 375, height: 740 },
    });
    phone.setDefaultTimeout(7000);
    await phone.goto(url);
    for (let i = 0; i < 9; i++)
      await phone.getByText("Ningún día", { exact: true }).click();
    await phone.locator(".submit").click();
    await phone.getByText("✓ Respuestas recibidas").waitFor();
    const token = url.split("#")[1];
    assert.equal(
      (await post("submit", { token, answers: Array(9).fill(1) })).status(),
      409,
    );
    await page.reload();
    await page.getByRole("button", { name: /Por revisar · 1/ }).click();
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
  const db = client.db(env.MONGODB_DB);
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
    assert.equal(await answer(db, key, null, false), 200);
    const invites = db.collection("web_invites");
    await invites.updateOne(
      { id, kind: "Email" },
      { $set: { remindAt: Date.now() - 1 } },
    );
    await Promise.all([tick(db), tick(db)]);
    assert.equal(calls.length, 2);
    assert.ok(JSON.parse(calls[1].opts.body).text.includes(key));
    await plan(db, { ...data, active: false });
    assert.equal(await answer(db, key, null, false), 410);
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
