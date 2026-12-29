import { randomUUID, createHmac } from "node:crypto";
import { requireWorkspace, workspace, validScope } from "./workspace.mjs";
import { clinicalWrite } from "./audit.mjs";
import { origin } from "./cloud.mjs";
import { hashToken } from "./responses.mjs";
import { sendRegistration } from "../mail/resend.mjs";

const day = 86400000;
function token(row) {
  return createHmac("sha256", process.env.PULSO_TOKEN_KEY).update(row.nonce).digest("base64url");
}
function live() {
  return process.env.PULSO_SEND === "yes" && !!process.env.RESEND_API_KEY && !!process.env.SMTP_FROM && !!origin()?.startsWith("https://");
}
function clean(data) {
  if (!data || typeof data.name !== "string" || !data.name.trim() || data.name.trim().length > 100 || !Array.isArray(data.activities) || !Array.isArray(data.questions) || data.activities.length > 20 || data.questions.length > 30) return;
  const approaches = ["TCC", "Psicoanálisis", "ACT", "Sistémica", "Mindfulness", "Integrativo", "Personalizado"];
  const value = {
    name: data.name.trim(), description: String(data.description || "").trim().slice(0, 1200),
    approach: approaches.includes(data.approach) ? data.approach : "Personalizado",
    category: String(data.category || "General").trim().slice(0, 80) || "General",
    duration: String(data.duration || "A acordar").trim().slice(0, 40) || "A acordar",
    reviewer: String(data.reviewer || "").trim().slice(0, 120),
    activities: data.activities.map(String).map((x) => x.trim()).filter(Boolean).slice(0, 20),
    questions: data.questions.map(String).map((x) => x.trim()).filter(Boolean).slice(0, 30),
  };
  if (!value.activities.length || !value.questions.length || value.activities.some((x) => x.length > 500) || value.questions.some((x) => x.length > 300)) return;
  return value;
}

export async function snapshotPrograms(db) {
  requireWorkspace(db);
  const [library, docs] = await Promise.all([
    db.programLibrary().find({}).sort({ updated: -1 }).toArray(),
    db.collection("web_programs").find({ type: { $in: ["template", "assignment"] } }).sort({ updated: -1 }).toArray(),
  ]);
  const programs = [...library.map((x) => ({ ...x.payload, id: x._id, updated: x.updated, source: "library" })), ...docs.filter((x) => x.type === "template").map((x) => ({ ...x.payload, id: x._id.slice(9), updated: x.updated, source: "custom" }))];
  const assignments = docs.filter((x) => x.type === "assignment").map(({ _id, payload, updated }) => ({ ...payload, id: payload.id, token: _id.slice(11), at: updated, ...(!payload.answeredAt && !live() && payload.state === "Pendiente" ? { url: origin() + "/encuesta#" + _id.slice(11) } : {}), ...(payload.answeredAt ? { answeredAt: payload.answeredAt } : {}) }));
  const programLive = live();
  return { programs, assignments, programLive, programSendEnabled: process.env.PULSO_SEND === "yes" };
}

export async function saveProgram(db, data) {
  requireWorkspace(db);
  const payload = clean(data);
  if (!payload) return false;
  const id = typeof data.id === "string" && !data.id.startsWith("base-") && await db.collection("web_programs").findOne({ _id: "template:" + data.id, type: "template" }) ? data.id : randomUUID().replaceAll("-", "");
  const updated = Date.now();
  const result = { ...payload, id, updated, source: "custom" };
  await clinicalWrite(db, "programs", {}, () => db.collection("web_programs").replaceOne({ _id: "template:" + id, type: "template" }, { _id: "template:" + id, type: "template", payload, updated }, { upsert: true }));
  return result;
}

export async function assignProgram(db, { id, programId, email, contactConsent }) {
  requireWorkspace(db);
  const programLive = live();
  if (programLive && contactConsent !== true) return false;
  const libraryItem = await db.programLibrary().findOne({ _id: programId });
  const customItem = libraryItem ? null : await db.collection("web_programs").findOne({ _id: "template:" + programId, type: "template" });
  const selected = libraryItem ? { ...libraryItem.payload, id: libraryItem._id } : customItem ? { ...customItem.payload, id: programId } : null;
  const patient = await db.collection("web_charts").findOne({ _id: id, archived: { $ne: true } }, { projection: { email: 1 } });
  const recipient = typeof email === "string" ? email.trim() : patient?.email;
  if (!selected || !patient || typeof recipient !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) return false;
  const nonce = randomUUID();
  const row = { id, kind: "Programa", nonce, created: Date.now(), expires: Date.now() + 3 * day, state: "Pendiente", ...(programLive && { contactConsentAt: Date.now() }) };
  const key = token(row);
  row._id = hashToken(key);
  const assignment = { id, programId, payload: selected, at: row.created, state: "Pendiente" };
  await clinicalWrite(db, "programs", { id, action: "assign" }, async (opts) => {
    await db.collection("web_invites").insertOne(row, opts);
    await db.collection("web_programs").insertOne({ _id: "assignment:" + key, type: "assignment", payload: assignment, updated: row.created }, opts);
    return true;
  });
  let result = { state: "Pendiente" };
  if (process.env.PULSO_SEND === "yes") {
    result = programLive ? await sendRegistration({ recipient, again: false, program: true, url: origin() + "/encuesta#" + key, expires: row.expires, key }, fetch, process.env) : { state: "Error de envío", reason: "Falta configurar PULSO_SEND, Resend y el origen HTTPS." };
    await db.collection("web_invites").updateOne({ _id: row._id }, { $set: { state: result.state } });
    await db.collection("web_programs").updateOne({ _id: "assignment:" + key }, { $set: { "payload.state": result.state } });
  }
  return { ok: true, state: result.state, reason: result.reason };
}

export async function checkProgram(db, key) {
  if (typeof key !== "string" || !/^[-\w]{43}$/.test(key)) return { status: 410 };
  const invite = await db.collection("web_invites").findOne({ _id: hashToken(key), kind: "Programa", expires: { $gt: Date.now() } }, { projection: { tenantId: 1, professionalId: 1 } });
  if (!invite || !validScope(invite)) return { status: 410 };
  const owner = workspace(db, invite);
  if (!(await owner.enabled())) return { status: 410 };
  const assignment = await owner.collection("web_programs").findOne({ _id: "assignment:" + key, type: "assignment" });
  if (!assignment) return { status: 410 };
  return { status: 200, used: !!assignment.payload.answeredAt, program: assignment.payload.payload };
}

export async function submitProgram(db, key, answers) {
  if (typeof key !== "string" || !/^[-\w]{43}$/.test(key) || !Array.isArray(answers)) return 422;
  const invite = await db.collection("web_invites").findOne({ _id: hashToken(key), kind: "Programa", expires: { $gt: Date.now() } }, { projection: { tenantId: 1, professionalId: 1 } });
  if (!invite || !validScope(invite)) return 410;
  const owner = workspace(db, invite);
  if (!(await owner.enabled())) return 410;
  const assignment = await owner.collection("web_programs").findOne({ _id: "assignment:" + key, type: "assignment" });
  if (!assignment || answers.length !== assignment.payload.payload.questions.length || answers.some((x) => typeof x !== "string" || !x.trim() || x.length > 2000)) return 422;
  const now = Date.now();
  const row = await owner.collection("web_invites").findOne({ _id: hashToken(key), kind: "Programa" });
  if (!row || row.expires <= now || !(await owner.enabled())) return 410;
  if (row.state === "Respondido") return 409;
  const result = await owner.collection("web_programs").updateOne({ _id: "assignment:" + key, "payload.answeredAt": { $exists: false } }, { $set: { "payload.answeredAt": now, "payload.answers": answers, "payload.state": "Respondido", updated: now } });
  if (!result.modifiedCount) return 409;
  await owner.collection("web_invites").updateOne({ _id: row._id }, { $set: { state: "Respondido" } });
  return 201;
}
