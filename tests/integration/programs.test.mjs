import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { assignProgram, snapshotPrograms } from "../../src/infrastructure/mongodb/programs.mjs";
import { seedProgramLibrary } from "../../src/infrastructure/mongodb/programLibrary.mjs";
import { installWebModel } from "../../src/infrastructure/mongodb/web-model.mjs";
import { workspace } from "../../src/infrastructure/mongodb/workspace.mjs";

const catalog = createRequire(import.meta.url)(
  "../../src/infrastructure/programCatalog.cjs",
);

test("biblioteca base de programas en Mongo", async (t) => {
  const mongo = await MongoMemoryReplSet.create({
    instanceOpts: [{ launchTimeout: 60000 }],
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  const client = new MongoClient(mongo.getUri());
  const prior = {
    PULSO_SEND: process.env.PULSO_SEND,
    PULSO_URL: process.env.PULSO_URL,
    PULSO_TOKEN_KEY: process.env.PULSO_TOKEN_KEY,
  };
  process.env.PULSO_SEND = "no";
  process.env.PULSO_URL = "https://pulso.test";
  process.env.PULSO_TOKEN_KEY = "program-test-token-key-12345678901234567890";
  try {
    const root = client.db("programs_test");
    await installWebModel(root);
    const db = workspace(root, {
      tenantId: "tenant-one",
      professionalId: "professional-one",
    });

    await t.test("mongo:web carga las iniciales sin sobrescribir Mongo", async () => {
      await seedProgramLibrary(root, catalog);
      assert.equal(
        await root.collection("web_program_library").countDocuments(),
        catalog.length,
      );
      const first = catalog[0];
      await root.collection("web_program_library").updateOne(
        { _id: first.id },
        { $set: { payload: { ...first, name: "Edición guardada en Mongo" } } },
      );
      await seedProgramLibrary(root, catalog);
      const persisted = await root
        .collection("web_program_library")
        .findOne({ _id: first.id });
      assert.equal(persisted.payload.name, "Edición guardada en Mongo");
      assert.equal(
        await root.collection("web_program_library").countDocuments(),
        catalog.length,
      );
    });

    await t.test("la vista lee la biblioteca desde Mongo", async () => {
      const result = await snapshotPrograms(db);
      assert.equal(result.programs.length, catalog.length);
      assert.ok(result.programs.every((item) => item.source === "library"));
      assert.ok(
        result.programs.some(
          (item) => item.name === "Edición guardada en Mongo",
        ),
      );
    });

    await t.test("se asigna una plantilla de Mongo al paciente del ámbito", async () => {
      const item = catalog[0];
      await root.collection("web_charts").insertOne({
        _id: "PAC-TEST1",
        tenantId: db.tenantId,
        professionalId: db.professionalId,
        name: "Paciente de prueba",
        notes: [],
        docs: [],
        buffers: {},
      });
      const assigned = await assignProgram(db, {
        id: "PAC-TEST1",
        programId: item.id,
        email: "prueba@example.invalid",
      });
      assert.equal(assigned.ok, true);
      assert.equal(assigned.state, "Pendiente");
      const result = await snapshotPrograms(db);
      assert.equal(result.assignments.length, 1);
      assert.equal(result.assignments[0].payload.name, "Edición guardada en Mongo");
      assert.equal(result.assignments[0].id, "PAC-TEST1");
    });

    await t.test("la lectura de asignaciones conserva el ámbito del consultorio", async () => {
      const other = workspace(root, {
        tenantId: "tenant-two",
        professionalId: "professional-two",
      });
      const result = await snapshotPrograms(other);
      assert.equal(result.programs.length, catalog.length);
      assert.equal(result.assignments.length, 0);
    });
  } finally {
    for (const [key, value] of Object.entries(prior)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await client.close();
    await mongo.stop();
  }
});
