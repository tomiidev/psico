import { randomBytes } from "node:crypto";
import access from "../http/access.cjs";
import { hashToken } from "./responses.mjs";
import { origin } from "./cloud.mjs";
import { sendPasswordReset } from "../mail/resend.mjs";

const profiles = (db) => db.collection("web_professional_profiles");
const authRows = (db) => db.collection("web_auth");
const validEmail = (value) => typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;

export async function getProfessional(db, session) {
  const row = await profiles(db).findOne({ _id: session.professionalId });
  return { username: session.username, name: row?.name ?? "", email: row?.email ?? "" };
}

export async function saveProfessional(db, session, data) {
  const name = typeof data.name === "string" ? data.name.trim() : "";
  const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  if (!name || name.length > 90 || !validEmail(email)) return null;
  await profiles(db).updateOne(
    { _id: session.professionalId },
    { $set: { tenantId: session.tenantId, professionalId: session.professionalId, name, email } },
    { upsert: true },
  );
  return { username: session.username, name, email };
}

export async function changePassword(db, session, data) {
  if (!(await access.matches(session.account, data.currentPassword))) return { status: 401 };
  let credential;
  try { credential = await access.credential(session.username, data.newPassword); }
  catch { return { status: 422 }; }
  const update = { $set: { credential }, $unset: { digest: 1, expires: 1, resetDigest: 1, resetExpires: 1 } };
  if (session.professionalId === "professional") {
    await authRows(db).updateOne({ _id: session.professionalId }, update, { upsert: true });
  } else {
    await db.collection("web_members").updateOne({ professionalId: session.professionalId }, { $set: { account: credential } });
    await authRows(db).updateOne({ _id: session.professionalId }, update);
  }
  return { status: 200 };
}

export async function requestPasswordReset(db, data) {
  const username = typeof data.username === "string" ? data.username.trim().toLowerCase() : "";
  const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  if (!username || !validEmail(email) || !(await limitReset(db, username))) return { status: 200 };
  let member;
  const initial = JSON.parse(Buffer.from(process.env.PULSO_ACCOUNT, "base64url").toString());
  if (username === (initial.username ?? "profesional")) member = { professionalId: "professional", account: initial };
  else member = await db.collection("web_members").findOne({ _id: username, active: true }, { projection: { professionalId: 1, account: 1 } });
  if (!member) return { status: 200 };
  const profile = await profiles(db).findOne({ _id: member.professionalId, email });
  if (!profile) return { status: 200 };
  const token = randomBytes(32).toString("base64url");
  await authRows(db).updateOne({ _id: member.professionalId }, { $set: { resetDigest: hashToken(token), resetExpires: Date.now() + 30 * 60 * 1000 } }, { upsert: true });
  await sendPasswordReset({ recipient: email, url: origin() + "/reset-password?token=" + token, key: hashToken(token) });
  return { status: 200 };
}

async function limitReset(db, username) {
  const { limit } = await import("./cloud.mjs");
  return limit(db, "password-reset:" + username, 3);
}

export async function resetPassword(db, data) {
  if (typeof data.token !== "string" || !/^[\w-]{43}$/.test(data.token)) return 400;
  let credential;
  try { credential = await access.credential("pending", data.newPassword); } catch { return 422; }
  const row = await authRows(db).findOneAndUpdate(
    { resetDigest: hashToken(data.token), resetExpires: { $gt: Date.now() } },
    { $unset: { resetDigest: 1, resetExpires: 1, digest: 1, expires: 1 }, $set: { credential } },
    { returnDocument: "before" },
  );
  if (!row) return 400;
  credential.username = row.username || (row._id === "professional" ? (JSON.parse(Buffer.from(process.env.PULSO_ACCOUNT, "base64url").toString()).username ?? "profesional") : "");
  if (row._id === "professional") await authRows(db).updateOne({ _id: row._id }, { $set: { credential } });
  else await db.collection("web_members").updateOne({ professionalId: row._id }, { $set: { account: credential } });
  return 200;
}
