import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { installWebModel } from "../../src/infrastructure/mongodb/web-model.mjs";
import {
  workspace,
  primary,
  clinicalCollections,
} from "../../src/infrastructure/mongodb/workspace.mjs";
import {
  contact,
  profiles,
  update,
  calendar,
} from "../../src/infrastructure/mongodb/charts.mjs";
import {
  answer,
  invite,
  results,
  review,
  plan,
  tick,
  snapshot,
  sendOnce,
} from "../../src/infrastructure/mongodb/delivery.mjs";
import { manage } from "../../src/infrastructure/mongodb/admin.mjs";
import { hashToken } from "../../src/infrastructure/mongodb/responses.mjs";

test("Permisos clínicos en una réplica temporal", async (t) => {
  Object.assign(process.env, {
    PULSO_URL: "https://example.invalid",
    PULSO_SEND: "no",
    PULSO_TOKEN_KEY: randomBytes(32).toString("base64url"),
  });
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const client = new MongoClient(mongo.getUri());
  const root = client.db("isolation");
  const originalFetch = globalThis.fetch;
  try {
    await installWebModel(root);
    const users = [
      primary,
      { tenantId: "default", professionalId: "b", role: "clinician" },
      { tenantId: "sur", professionalId: "c", role: "owner" },
    ];
    const spaces = users.map((u) => workspace(root, u));
    const [a, b, c] = spaces;
    const ids = [],
      tokens = [],
      keys = [];
    const requestId = randomUUID();
    const due = Date.now() + 86400000;
    const email = "test@example.invalid";
    const schedule = { email, period: 7, due, active: true, remind: true };
    const appointment = {
      revision: 1,
      action: "create",
      minutes: 45,
      start: Math.ceil(due / 60000) * 60000,
      period: 0,
      count: 1,
    };
    const answers = Array(9).fill(1);
    for (const [i, db] of spaces.entries()) {
      if (i)
        await root.collection("web_members").insertOne({
          ...users[i],
          _id: db.professionalId,
          account: {},
          active: true,
        });
      await db
        .collection("web_agenda")
        .insertOne({ _id: db.agendaId, rows: [], version: 1, next: 1 });
      const { id } = await update(db, {
        action: "create",
        name: "Paciente Test",
        email,
        requestId,
      });
      ids.push(id);
      assert.deepEqual(await contact(db, id), { email });
      if (i) assert.equal(await contact(a, id), null);
      await assert.rejects(contact(root, id), /contexto/);
      await update(db, { id, action: "note", body: "Prueba", path: null });
      await update(db, {
        id,
        action: "document",
        title: "test.pdf",
        base64: Buffer.from("%PDF-test").toString("base64"),
      });
      await calendar(db, { id, ...appointment });
      await plan(db, { id, ...schedule });
      const token = (await invite(db, id)).url.split("#")[1];
      assert.equal(await answer(root, token, answers, true), 201);
      keys.push(hashToken(token));
      tokens.push((await invite(db, id)).url.split("#")[1]);
    }
    assert.equal(new Set(ids).size, 3);
    await t.test(
      "El repositorio exige contexto y conserva la asignación",
      async () => {
        await assert.rejects(profiles(root), /contexto/);
        await assert.rejects(results(root), /contexto/);
        await assert.rejects(tick(root), /contexto/);
        assert.throws(() => workspace(root, { ...primary, tenantId: "sur" }));
        assert.throws(() => a.collection("web_members"));
        assert.throws(() =>
          a
            .collection("web_charts")
            .updateOne({}, { $set: { tenantId: "sur" } }),
        );
      },
    );
    for (const [i, db] of spaces.entries()) {
      await t.test(
        "Lecturas y escrituras de " + db.professionalId,
        async () => {
          assert.deepEqual(Object.keys(await profiles(db)), [ids[i]]);
          assert.deepEqual(Object.keys(await results(db)), [ids[i]]);
          assert.deepEqual(
            (await calendar(db)).rows.map((r) => r.id),
            [ids[i]],
          );
          const snap = await snapshot(db);
          assert.deepEqual(
            snap.plans.map((p) => p.id),
            [ids[i]],
          );
          assert.ok(snap.history.every((r) => r.id === ids[i]));
          for (const [j, id] of ids.entries()) {
            if (i === j) continue;
            const capture = () =>
              Promise.all(
                clinicalCollections.map((name) =>
                  spaces[j]
                    .collection(name)
                    .find({})
                    .sort({ _id: 1 })
                    .toArray(),
                ),
              );
            const before = await capture();
            assert.equal(
              await db.collection("web_files").findOne({ _id: id + ":1" }),
              null,
            );
            assert.equal(
              await db
                .collection("web_charts")
                .findOne({ _id: id, ...users[j] }),
              null,
            );
            for (const fields of [
              {
                action: "personal",
                name: "Otro Nombre",
                email,
                phone: "",
                birth: "",
              },
              {
                action: "clinical",
                reason: "a",
                background: "b",
                goals: "c",
                next: "d",
              },
              { action: "note", body: "Nota", path: null },
              {
                action: "correct",
                note: 1,
                version: 0,
                reason: "test",
                body: "cambio",
              },
              { action: "draft", kind: "note", value: { body: "nuevo" } },
              {
                action: "document",
                title: "test.pdf",
                base64: Buffer.from("%PDF-test").toString("base64"),
              },
              { action: "archive" },
              { action: "reactivate" },
            ])
              assert.equal(await update(db, { id, ...fields }), undefined);
            assert.equal(
              await calendar(db, { ...appointment, id, revision: 2 }),
              undefined,
            );
            assert.equal(await invite(db, id), undefined);
            assert.equal(
              await plan(db, { ...schedule, id, active: false }),
              undefined,
            );
            assert.equal(await review(db, { id, keys: [keys[j]] }), undefined);
            assert.equal(
              await review(db, { id: ids[i], keys: [keys[i], keys[j]] }),
              undefined,
            );
            assert.equal((await results(db))[ids[i]][0].reviewed, false);
            assert.deepEqual(await capture(), before);
          }
        },
      );
    }
    await t.test("La revisión propia es idempotente", async () => {
      for (let i = 0; i < 2; i++)
        assert.ok((await review(a, { id: ids[0], keys: [keys[0]] })).ok);
      assert.equal((await results(a))[ids[0]][0].reviewed, true);
    });
    await t.test(
      "Suspensión, baja individual y reactivación de enlaces y cron",
      async () => {
        const change = (status) =>
          manage(
            root,
            {
              action: "subscription",
              tenantId: "default",
              name: "Centro",
              status,
              planId: "",
              renewal: "",
            },
            "test",
          );
        const toggle = (active) =>
          manage(
            root,
            { action: "toggle", tenantId: "default", id: "b", active },
            "test",
          );
        await change("suspended");
        for (const db of spaces)
          await db
            .collection("web_charts")
            .updateMany({}, { $set: { "plan.due": 1 } });
        for (const db of spaces) await tick(db);
        for (const i of [0, 1]) {
          assert.equal((await snapshot(spaces[i])).plans[0].due, 1);
          assert.equal(await answer(root, tokens[i], null, false), 410);
          assert.equal(await answer(root, tokens[i], answers, true), 410);
        }
        assert.ok((await snapshot(c)).plans[0].due > 1);
        assert.equal(await answer(root, tokens[2], null, false), 200);
        await change("active");
        await toggle(false);
        assert.equal(await answer(root, tokens[0], null, false), 200);
        assert.equal(await answer(root, tokens[1], answers, true), 410);
        await tick(b);
        assert.equal((await snapshot(b)).plans[0].due, 1);
        await toggle(true);
        assert.equal(await answer(root, tokens[1], answers, true), 201);
        assert.equal(await answer(root, tokens[1], answers, true), 409);
      },
    );
    await t.test(
      "La invitación requiere una ficha vigente del mismo profesional",
      async () => {
        const db = c.collection("web_charts");
        await db.updateOne({ _id: ids[2] }, { $set: { archived: true } });
        assert.equal(await answer(root, tokens[2], answers, true), 410);
        await db.updateOne({ _id: ids[2] }, { $set: { archived: false } });
        await c
          .collection("web_invites")
          .updateOne({ _id: hashToken(tokens[2]) }, { $set: { id: ids[0] } });
        assert.equal(await answer(root, tokens[2], answers, true), 410);
      },
    );
    await t.test(
      "archivo revierte agenda y enlace si falla la ficha",
      async () => {
        const { id } = await update(a, {
          action: "create",
          name: "Prueba",
          email,
          requestId: randomUUID(),
        });
        const key = (await invite(a, id)).url.split("#")[1];
        const before = await calendar(a);
        const failing = workspace(
          {
            client: root.client,
            collection(name) {
              const collection = root.collection(name);
              if (name === "web_charts")
                collection.replaceOne = async () => {
                  throw Error("fallo simulado");
                };
              return collection;
            },
          },
          primary,
        );
        await assert.rejects(
          update(failing, { id, action: "archive" }),
          /fallo simulado/,
        );
        assert.deepEqual(await calendar(a), before);
        assert.equal(await answer(root, key, null, false), 200);
        const [archived, booked] = await Promise.all([
          update(a, { id, action: "archive" }),
          calendar(a, {
            ...appointment,
            id,
            revision: before.version,
            start: appointment.start + 86400000,
          }),
        ]);
        assert.notEqual(Boolean(archived?.archived), Boolean(booked?.affected));
        assert.equal(
          (await calendar(a)).rows.some((row) => row.id === id),
          !archived,
        );
      },
    );
    await t.test(
      "dos respuestas simultáneas consumen un solo enlace",
      async () => {
        const key = (await invite(a, ids[0])).url.split("#")[1];
        const submit = () => answer(root, key, answers, true);
        assert.deepEqual(
          (await Promise.all([submit(), submit()])).sort(),
          [201, 409],
        );
      },
    );
    await t.test("un fallo de auditoría revierte nota y recibo", async () => {
      const cmd = {
        action: "note",
        id: ids[0],
        body: "Nota temporal",
        path: null,
        requestId: randomUUID(),
      };
      const before = await profiles(a);
      const failing = workspace(
        {
          client: root.client,
          collection(name) {
            if (name === "web_audit")
              return {
                insertOne: async () => {
                  throw Error("audit failed");
                },
              };
            return root.collection(name);
          },
        },
        primary,
      );
      await assert.rejects(update(failing, cmd), /audit failed/);
      assert.deepEqual(await profiles(a), before);
      assert.equal(
        await a.collection("web_receipts").findOne({ _id: cmd.requestId }),
        null,
      );
      const result = await update(a, cmd);
      assert.deepEqual(await update(a, cmd), result);
      assert.equal(
        (await profiles(a))[cmd.id].notes.length,
        before[cmd.id].notes.length + 1,
      );
    });
    await t.test(
      "dos cron concilian envíos inciertos sin reemitirlos",
      async () => {
        const id = ids[0],
          invites = a.collection("web_invites");
        const row = {
          _id: hashToken(randomUUID()),
          id,
          kind: "Email",
          created: Date.now() - 180000,
          expires: due,
          state: "Enviando",
        };
        await invites.insertOne(row);
        const reminder = {
          ...row,
          _id: hashToken(randomUUID()),
          state: "Pendiente",
          reminder: "Enviando",
          reminderStarted: row.created,
        };
        const recent = {
          ...reminder,
          _id: hashToken(randomUUID()),
          reminderStarted: Date.now(),
        };
        await invites.insertOne(reminder);
        await invites.insertOne(recent);
        await Promise.all([tick(a), tick(a)]);
        assert.equal(
          (await invites.findOne({ _id: reminder._id })).reminder,
          "Verificar envío",
        );
        assert.equal(
          (await invites.findOne({ _id: recent._id })).reminder,
          "Enviando",
        );
        assert.equal(
          (await invites.findOne({ _id: row._id })).state,
          "Verificar envío",
        );
      },
    );
    await t.test("Correo simulado solo para la ficha propia", async () => {
      const calls = [];
      globalThis.fetch = async (url, o) => {
        calls.push(JSON.parse(o.body).to);
        return new Response();
      };
      Object.assign(process.env, {
        PULSO_SEND: "yes",
        RESEND_API_KEY: "test",
        SMTP_FROM: email,
      });
      for (const id of ids.slice(1))
        assert.equal(
          await sendOnce(a, { id, email, confirmLive: true }),
          undefined,
        );
      assert.equal(
        (
          await sendOnce(a, {
            id: ids[0],
            email,
            confirmLive: true,
            contactConsent: true,
          })
        ).state,
        "Pendiente",
      );
      assert.deepEqual(calls, [[email]]);
    });
  } finally {
    globalThis.fetch = originalFetch;
    await client.close();
    await mongo.stop();
  }
});
