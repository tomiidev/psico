import { primary, workspace } from "./workspace.mjs";
import { MongoClient } from "mongodb";
import { randomBytes } from "node:crypto";
import access from "../http/access.cjs";
import { hashToken } from "./responses.mjs";

export const cloud = () =>
  !!process.env.VERCEL || process.env.PULSO_CLOUD === "1";
export function origin() {
  const url = process.env.PULSO_URL?.replace(/\/$/, "");
  if (process.env.VERCEL_ENV !== "production") return url;
  // Production QR links and POST origin checks must use the same public host.
  if (
    /^https:\/\/[\w.-]+$/i.test(url) &&
    !/^https:\/\/(localhost|127\.|0\.0\.0\.0)/i.test(url)
  )
    return url;
  return (
    "https://" +
    (process.env.VERCEL_PROJECT_PRODUCTION_URL || "psico-sepia.vercel.app")
  );
}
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
      db.collection("web_agenda").updateOne(
        { _id: "main" },
        {
          $setOnInsert: {
            tenantId: primary.tenantId,
            professionalId: primary.professionalId,
            version: 1,
            rows: [],
            next: 1,
          },
        },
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

export function initialAccount() {
  return JSON.parse(
    Buffer.from(process.env.PULSO_ACCOUNT, "base64url").toString(),
  );
}
export async function suspended(db, tenantId) {
  return !!(await db
    .collection("web_tenants")
    .findOne(
      { _id: tenantId, status: "suspended" },
      { projection: { _id: 1 } },
    ));
}
async function identity(db, username) {
  const account = initialAccount();
  if (username === (account.username ?? "profesional"))
    return { ...primary, account };
  return db.collection("web_members").findOne({ _id: username, active: true });
}
function fingerprint({ account, tenantId, professionalId, role }) {
  return hashToken(JSON.stringify([account, tenantId, professionalId, role]));
}
export async function sessionFor(db, token) {
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  const row = await db.collection("web_auth").findOne({
    digest: hashToken(token),
    expires: { $gt: Date.now() },
  });
  if (!row?.username) return null;
  const member = await identity(db, row.username);
  if (
    !member ||
    (await suspended(db, member.tenantId)) ||
    member.professionalId !== row._id ||
    fingerprint(member) !== row.account
  )
    return null;
  const { tenantId, professionalId, role } = member;
  return {
    username: row.username,
    tenantId,
    professionalId,
    role,
    expires: row.expires,
  };
}
export async function signIn(db, form) {
  const username = String(form.get("username") ?? "")
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9._@-]{1,80}$/.test(username)) return { status: 401 };
  if (!(await limit(db, "login:" + username, 5))) return { status: 429 };
  const member = await identity(db, username);
  if (
    !(await access.verify(member?.account ?? initialAccount(), form)) ||
    !member ||
    (await suspended(db, member.tenantId))
  )
    return { status: 401 };
  const scoped = workspace(db, member);
  await scoped
    .collection("web_agenda")
    .updateOne(
      { _id: scoped.agendaId },
      { $setOnInsert: { version: 1, rows: [], next: 1 } },
      { upsert: true },
    );
  const token = randomBytes(32).toString("base64url");
  await db.collection("web_auth").updateOne(
    { _id: member.professionalId },
    {
      $setOnInsert: { step: 0 },
      $set: {
        username,
        account: fingerprint(member),
        digest: hashToken(token),
        expires: Date.now() + access.lifetime,
      },
    },
    { upsert: true },
  );
  return { token };
}
