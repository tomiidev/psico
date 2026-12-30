import { authenticate, resolveSession } from "../../application/session.mjs";
import { primary, workspace, enabled } from "./workspace.mjs";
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
async function identity(db, username) {
  const account = initialAccount();
  if (username === (account.username ?? "profesional")) {
    const auth = await db.collection("web_auth").findOne({ _id: primary.professionalId }, { projection: { credential: 1 } });
    return { ...primary, account: auth?.credential ?? account };
  }
  const member = await db.collection("web_members").findOne({
    _id: username,
    active: true,
    role: { $in: ["owner", "clinician"] },
  });
  return member &&
    member.professionalId !== primary.professionalId &&
    member.account?.username === username
    ? member
    : null;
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
  return resolveSession(
    row && {
      username: row.username,
      professionalId: row._id,
      account: row.account,
      expires: row.expires,
    },
    {
      identity: (username) => identity(db, username),
      enabled: (member) => enabled(db, member),
      fingerprint,
    },
  );
}
export async function signIn(db, form) {
  const result = await authenticate(
    { username: form.get("username"), password: form.get("password") },
    {
      allow: (name) => limit(db, "login:" + name, 5),
      identity: (name) => identity(db, name),
      verify: (account) => access.verify(account ?? initialAccount(), form),
      enabled: (member) => enabled(db, member),
      async ensureAgenda(member) {
        const scoped = workspace(db, member);
        await scoped
          .collection("web_agenda")
          .updateOne(
            { _id: scoped.agendaId },
            { $setOnInsert: { version: 1, rows: [], next: 1 } },
            { upsert: true },
          );
      },
      async issue(member, username) {
        const token = randomBytes(32).toString("base64url");
        await db
          .collection("web_auth")
          .updateOne(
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
        return token;
      },
    },
  );
  return result.error
    ? { status: result.error === "limited" ? 429 : 401 }
    : result;
}

export function signOut(root, token) {
  return root
    .collection("web_auth")
    .updateOne(
      { digest: hashToken(token) },
      { $unset: { digest: 1, expires: 1 } },
    );
}
