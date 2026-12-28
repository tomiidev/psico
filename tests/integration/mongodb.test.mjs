import { test } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient, ObjectId } from "mongodb";
import { installModel } from "../../src/infrastructure/mongodb/install.mjs";
import {
  hashToken,
  receiveResponse,
} from "../../src/infrastructure/mongodb/responses.mjs";
import { model } from "../../src/infrastructure/mongodb/model.mjs";
test("Pulso en MongoDB temporal", async (t) => {
  const server = await MongoMemoryServer.create({
    instance: { launchTimeout: 60000, ip: "127.0.0.1" },
  });
  const client = new MongoClient(server.getUri());
  try {
    const db = client.db("pulso_test"),
      questionnaireId = await installModel(db);
    const at = new Date(Date.now() - 5000),
      createdAt = at,
      updatedAt = at;
    const professionalId = new ObjectId(),
      patientId = new ObjectId(),
      owner = { professionalId, patientId };
    const patient = {
      code: "PAC-014",
      name: "Lucía",
      searchName: "lucia",
      createdAt,
      updatedAt,
    };
    const appointment = {
      ...owner,
      num: 1,
      start: at,
      minutes: 50,
      state: "scheduled",
      series: { id: "s1", seq: 0, period: 7 },
    };
    const invite = {
      ...owner,
      questionnaireId,
      kind: "Simulación",
      state: "Pendiente",
      createdAt,
      expiresAt: new Date(Date.now() + 60000),
      tokenHash: hashToken("prueba"),
      remindAt: new Date(),
      sealedToken: Buffer.from("test"),
    };
    const add = (name, data) => db.collection(name).insertOne({ ...data });
    const rejects = (name, data, code = 121) =>
      assert.rejects(add(name, data), { code });
    await t.test("instalación repetible y catálogo único", async () => {
      assert.ok(questionnaireId.equals(await installModel(db)));
      assert.equal(await db.collection("questionnaires").countDocuments(), 1);
      assert.equal(
        (await db.listCollections().toArray()).length,
        Object.keys(model).length,
      );
    });
    await t.test("directorio, fichas y datos clínicos separados", async () => {
      await add("professionals", {
        _id: professionalId,
        name: "Profesional demo",
        timezone: "America/Montevideo",
        createdAt,
      });
      await add("patients", { _id: patientId, ...patient });
      await rejects("patients", patient, 11000);
      await rejects("patients", {
        ...patient,
        code: "PAC-100",
        reason: "privado",
      });
      const chart = {
        ...owner,
        openedAt: at,
        updatedAt,
        version: 1,
        origin: "demo",
      };
      await add("charts", chart);
      await rejects("charts", chart, 11000);
      const note = {
        ...owner,
        createdAt,
        body: "Nota",
        origin: "consultation",
        path: ["A", "B"],
      };
      await add("notes", note);
      await rejects("notes", { ...note, path: ["A"] });
      await add("notes", { ...note, origin: "demo", path: ["A", "B", "C"] });
      const doc = {
        ...owner,
        num: 1,
        createdAt,
        title: "prueba.pdf",
        content: Buffer.from("%PDF-"),
      };
      await add("documents", doc);
      await rejects("documents", {
        ...doc,
        num: 2,
        content: Buffer.alloc(5242881),
      });
    });
    await t.test("agenda, series y cancelaciones", async () => {
      await add("calendars", { professionalId, version: 1, nextNumber: 2 });
      await add("sessions", appointment);
      await rejects("sessions", { ...appointment, num: 2 }, 11000);
      await rejects("sessions", { ...appointment, num: 3, state: "cancelled" });
      await rejects("sessions", { ...appointment, num: 4, minutes: 9 });
    });
    await t.test("planes, mediciones, revisiones y vencimiento", async () => {
      const plan = {
        ...owner,
        active: true,
        live: false,
        remind: true,
        due: at,
        period: 14,
        updatedAt,
      };
      await add("plans", plan);
      await rejects("plans", { ...plan, period: 3 });
      const { insertedId } = await add("measurements", {
        ...owner,
        at,
        source: "demo",
        phq9: 6,
      });
      await add("reviews", {
        ...owner,
        reviewedAt: at,
        lastMeasurementId: insertedId,
      });
      await rejects("measurements", {
        ...owner,
        at,
        source: "device",
        stabilityPercent: 101,
      });
      await add("invitations", {
        ...invite,
        tokenHash: hashToken("expired"),
        expiresAt: new Date(Date.now() - 1000),
      });
      assert.equal(await receiveResponse(db, "expired", Array(9).fill(1)), 410);
    });
    await t.test(
      "un solo envío concurrente y puntaje consistente",
      async () => {
        await add("invitations", invite);
        const answers = Array(9).fill(2);
        const { remindAt, sealedToken, ...base } = invite;
        const answered = {
          ...base,
          tokenHash: hashToken("bad"),
          state: "Respondido",
          response: { at: new Date(), answers, total: 3 },
        };
        await rejects("invitations", answered);
        await add("invitations", {
          ...answered,
          response: { ...answered.response, total: 18 },
        });
        assert.equal(await receiveResponse(db, "prueba", [1]), 422);
        const codes = await Promise.all(
          [1, 2].map(() => receiveResponse(db, "prueba", answers)),
        );
        assert.deepEqual(codes.sort(), [201, 409]);
        const saved = await db
          .collection("invitations")
          .findOne({ tokenHash: invite.tokenHash });
        assert.equal(saved.response.total, 18);
        assert.ok(!saved.sealedToken && !saved.remindAt);
      },
    );
  } finally {
    await client.close();
    await server.stop();
  }
});
