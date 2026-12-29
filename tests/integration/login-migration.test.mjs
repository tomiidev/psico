import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { randomBytes } from "node:crypto";
import access from "../../src/infrastructure/http/access.cjs";
import { connect } from "../../src/infrastructure/mongodb/cloud.mjs";
import { migrateWeb } from "../../src/infrastructure/mongodb/web-model.mjs";
import { POST } from "../../src/app/[...path]/route.js";

test("El ingreso informa una agenda sin migrar y funciona tras asignarla", async () => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  let db;
  try {
    const { account, password } = await access.enroll();
    const origin = "http://127.0.0.1:3178";
    Object.assign(process.env, {
      PULSO_CLOUD: "1",
      VERCEL_ENV: "",
      PULSO_URL: origin,
      MONGODB_URI: mongo.getUri(),
      MONGODB_DB: "test_login",
      PULSO_ACCOUNT: Buffer.from(JSON.stringify(account)).toString("base64url"),
      PULSO_TOKEN_KEY: randomBytes(32).toString("base64url"),
    });
    db = await connect();
    await db
      .collection("web_agenda")
      .updateOne(
        { _id: "main" },
        { $unset: { tenantId: 1, professionalId: 1 } },
      );
    const login = () =>
      POST(
        Object.assign(
          new Request(origin + "/login", {
            method: "POST",
            headers: { origin },
            body: new URLSearchParams({ username: account.username, password }),
          }),
          { cookies: new Map() },
        ),
        { params: { path: ["login"] } },
      );
    const failed = await login();
    assert.equal(failed.status, 503);
    assert.match(await failed.text(), /migración/);
    await migrateWeb(db);
    assert.equal((await login()).status, 303);
  } finally {
    await db?.client.close();
    await mongo.stop();
  }
});
