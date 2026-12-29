import { MongoClient } from "mongodb";
import { randomBytes } from "node:crypto";
import access from "../http/access.cjs";
import { hashToken } from "./responses.mjs";

export const cloud = () =>
  !!process.env.VERCEL || process.env.PULSO_CLOUD === "1";
export const origin = () => process.env.PULSO_URL?.replace(/\/$/, "");
export const configured = () =>
  Boolean(
    process.env.MONGODB_URI &&
    process.env.PULSO_ACCOUNT &&
    process.env.PULSO_TOKEN_KEY?.length >= 43 &&
    (/^https:\/\/[\w.-]+$/i.test(origin()) ||
      (!process.env.VERCEL && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin()))),
  );
let pending;
export async function connect() {
  if (!configured()) throw Error("Configuración incompleta");
  if (!pending)
    pending = initialize().catch((e) => {
      pending = undefined;
      throw e;
    });
  return pending;
}
async function initialize() {
  const client = new MongoClient(process.env.MONGODB_URI, {
    maxPoolSize: 6,
    serverSelectionTimeoutMS: 5000,
  });
  try {
    const db = client.db(process.env.MONGODB_DB || "pulso");
    await Promise.all([
      db
        .collection("web_limits")
        .createIndex({ until: 1 }, { expireAfterSeconds: 0 }),
      db.collection("web_invites").createIndex({ id: 1, kind: 1 }),
      db.collection("web_invites").createIndex({ remindAt: 1 }),
      db.collection("web_charts").createIndex({ "plan.due": 1 }),
      db
        .collection("web_agenda")
        .updateOne(
          { _id: "main" },
          { $setOnInsert: { version: 1, rows: [], next: 1 } },
          { upsert: true },
        ),
    ]);
    return db;
  } catch (e) {
    await client.close();
    throw e;
  }
}
export function atomic(db, work) {
  return db.client.withSession((session) =>
    session.withTransaction(() => work({ session }), {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
    }),
  );
}
export async function limit(db, key, max) {
  const minute = Math.floor(Date.now() / 60000);
  const row = await db
    .collection("web_limits")
    .findOneAndUpdate(
      { _id: hashToken(key + ":" + minute) },
      { $inc: { count: 1 }, $set: { until: new Date((minute + 2) * 60000) } },
      { upsert: true, returnDocument: "after" },
    );
  return row.count <= max;
}
export async function sessionFor(db, token) {
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  return db
    .collection("web_auth")
    .findOne({
      _id: "professional",
      account: hashToken(process.env.PULSO_ACCOUNT),
      digest: hashToken(token),
      expires: { $gt: Date.now() },
    });
}
export async function signIn(db, form) {
  if (!(await limit(db, "login", 5))) return { status: 429 };
  const account = JSON.parse(
    Buffer.from(process.env.PULSO_ACCOUNT, "base64url").toString(),
  );
  if (!(await access.verify(account, form))) return { status: 401 };
  const token = randomBytes(32).toString("base64url");
  await db.collection("web_auth").updateOne(
    { _id: "professional" },
    {
      // Existing Atlas validators require this numeric field.
      $setOnInsert: { step: 0 },
      $set: {
        account: hashToken(process.env.PULSO_ACCOUNT),
        digest: hashToken(token),
        expires: Date.now() + access.lifetime,
      },
    },
    { upsert: true },
  );
  return { token };
}
