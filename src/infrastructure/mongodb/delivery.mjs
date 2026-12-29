import { randomUUID, createHmac } from "node:crypto";
import routineRules from "../../domain/routine.cjs";
import qr from "qrcode";
import rules from "../../domain/followup.cjs";
import { atomic, origin } from "./cloud.mjs";
import { cancel } from "./charts.mjs";
import { hashToken } from "./responses.mjs";

const day = 86400000;
function live() {
  if (process.env.PULSO_SEND !== "yes") return false;
  if (
    !process.env.RESEND_API_KEY ||
    !process.env.SMTP_FROM ||
    !origin()?.startsWith("https://")
  )
    throw Error("Falta configurar Resend");
  return true;
}
const token = (row) =>
  createHmac("sha256", process.env.PULSO_TOKEN_KEY)
    .update(row.nonce)
    .digest("base64url");
const link = (row) => origin() + "/encuesta#" + token(row);
const active = { state: { $in: ["Pendiente", "Enviando", "Verificar envío"] } };
async function issue(db, id, kind, opts, remind = false) {
  const created = Date.now();
  const row = {
    id,
    kind,
    nonce: randomUUID(),
    created,
    expires: rules.inviteExpiry(kind, created),
    state:
      kind === "Email" || kind === "Correo único" ? "Enviando" : "Pendiente",
  };
  if (remind) row.remindAt = created + day;
  row._id = hashToken(token(row));
  const invites = db.collection("web_invites");
  await invites.updateMany(
    { id, kind, ...active },
    { $set: { state: "Reemplazado" }, $unset: { remindAt: 1 } },
    opts,
  );
  await invites.insertOne(row, opts);
  return row;
}
export async function invite(db, id) {
  const row = await atomic(db, async (opts) => {
    const claim = await db
      .collection("web_charts")
      .updateOne(
        { _id: id, archived: { $ne: true } },
        { $inc: { serial: 1 } },
        opts,
      );
    if (claim.matchedCount) return issue(db, id, "QR", opts);
  });
  if (!row) return;
  const url = link(row);
  return {
    url,
    cloud: true,
    qr: await qr.toDataURL(url, { width: 240, margin: 2 }),
  };
}
export async function answer(db, key, answers, submit, input) {
  if (typeof key !== "string" || !/^[-\w]{43}$/.test(key)) return 410;
  const coll = db.collection("web_invites"),
    query = {
      tenantId: { $type: "string" },
      professionalId: { $type: "string" },
      _id: hashToken(key),
      expires: { $gt: Date.now() },
    };
  if (submit) {
    const routine = routineRules.scoreRoutine(input);
    if ((input !== undefined && !routine) || !rules.validAnswers(answers))
      return 422;
    const saved = await coll.updateOne(
      { ...query, ...active },
      {
        $set: {
          state: "Respondido",
          at: Date.now(),
          answers,
          ...(routine && { routine }),
          total: answers.reduce((a, b) => a + b, 0),
        },
        $unset: { remindAt: 1, nonce: 1 },
      },
    );
    if (saved.modifiedCount) return 201;
  }
  const row = await coll.findOne(query);
  if (row?.state === "Respondido") return 409;
  return !submit && active.state.$in.includes(row?.state) ? 200 : 410;
}
export async function results(db) {
  const out = {};
  for await (const { _id, id, answers, total, at, reviewed, routine } of db
    .collection("web_invites")
    .find({ state: "Respondido" })
    .sort({ at: 1, _id: 1 })) {
    (out[id] ??= []).push({
      key: _id,
      answers,
      total,
      at,
      reviewed: !!reviewed,
      ...(routine && { routine }),
    });
  }
  return out;
}
export async function review(db, { id, keys }) {
  if (
    !Array.isArray(keys) ||
    !keys.length ||
    !keys.every((k) => typeof k === "string" && /^[a-f0-9]{64}$/.test(k))
  )
    return;
  await db.collection("web_invites").updateMany(
    {
      id,
      _id: { $in: keys },
      state: "Respondido",
      reviewed: { $exists: false },
    },
    { $set: { reviewed: { at: new Date(), by: db.professionalId } } },
  );
  return { ok: true };
}
export async function snapshot(db) {
  const plans = await db
    .collection("web_charts")
    .find({ plan: { $exists: true } }, { projection: { plan: 1 } })
    .map((c) => c.plan)
    .toArray();
  const history = [];
  for await (const row of db
    .collection("web_invites")
    .find({})
    .sort({ created: -1 })) {
    const { id, kind, created, expires, at, total, reminder } = row;
    let state = row.state;
    if (state === "Pendiente" && expires <= Date.now()) state = "Sin respuesta";
    if (state === "Enviando" && created < Date.now() - 120000)
      state = "Verificar envío";
    const url =
      !live() && kind === "Simulación" && state === "Pendiente"
        ? link(row)
        : undefined;
    history.push({
      id,
      kind,
      created,
      expires,
      at,
      total,
      reminder,
      state,
      url,
    });
  }
  return { plans, history, live: live() };
}
export async function plan(db, data) {
  if (
    !rules.validPlan(data, live()) ||
    (live() && data.active && data.confirmLive !== true)
  )
    return;
  const { id, email, due, period, active, remind } = data;
  const saved = await atomic(db, async (opts) => {
    const charts = db.collection("web_charts"),
      c = await charts.findOne({ _id: id, archived: { $ne: true } }, opts);
    if (!c) return;
    if (!active || c.email !== email || c.plan?.live !== +live())
      await cancel(db, id, opts);
    if (!remind)
      await db
        .collection("web_invites")
        .updateMany({ id }, { $unset: { remindAt: 1 } }, opts);
    await charts.updateOne(
      { _id: id },
      {
        $set: {
          email,
          plan: {
            id,
            due,
            period,
            active: +active,
            remind: +remind,
            live: +live(),
          },
        },
      },
      opts,
    );
    return { ok: true };
  });
  if (saved && active && due <= Date.now()) await dispatch(db, id);
  return saved;
}
export async function sendOnce(db, { id, email, confirmLive }) {
  if (!live() || confirmLive !== true || !rules.validEmail(email)) return;
  const row = await atomic(db, async (opts) => {
    const claim = await db
      .collection("web_charts")
      .updateOne(
        { _id: id, archived: { $ne: true } },
        { $inc: { serial: 1 } },
        opts,
      );
    if (claim.matchedCount) return issue(db, id, "Correo único", opts);
  });
  if (row) return deliver(db, row, false, email);
}
function rejection(status, message) {
  if (status === 429)
    return "Revisá la cuota y el límite de solicitudes de Resend.";
  if (status === 401 || /api key/i.test(message))
    return "Revisá RESEND_API_KEY y sus permisos de envío.";
  if (/testing emails|your own email/i.test(message))
    return "El remitente de prueba solo permite enviar a la dirección de la cuenta de Resend.";
  if (/domain|from|sender/i.test(message))
    return "Revisá SMTP_FROM y la verificación del dominio en Resend.";
  return "Consultá el último POST /emails en los registros de Resend.";
}
async function deliver(db, row, again = false, recipient) {
  const coll = db.collection("web_invites");
  const field = again ? "reminder" : "state";
  const filter = {
    _id: row._id,
    [field]: "Enviando",
    ...(again ? { state: "Pendiente" } : {}),
  };
  const patient = await db.collection("web_charts").findOne({
    _id: row.id,
    ...(recipient ? {} : { "plan.active": 1, "plan.live": 1 }),
    archived: { $ne: true },
  });
  if (!patient || !(await coll.findOne(filter))) return { state: "Cancelado" };
  let state = "Verificar envío";
  let reason;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Idempotency-Key": row.nonce + "-" + field,
      },
      body: JSON.stringify({
        from: process.env.SMTP_FROM,
        to: [recipient ?? patient.email],
        subject: again
          ? "Recordatorio de tu registro"
          : "Tu registro está disponible",
        text:
          "Podés completar tu registro desde este enlace personal de un solo uso. No lo compartas.\n\n" +
          link(row) +
          "\n\nDisponible hasta " +
          new Date(row.expires).toLocaleString("es-UY", {
            timeZone: "America/Montevideo",
          }) +
          " (Uruguay). Si no esperabas este mensaje, ignoralo.",
      }),
    });
    if (res.ok) state = again ? "Enviado" : "Pendiente";
    else if (res.status < 500) {
      state = "Error de envío";
      const body = await res.json().catch(() => null);
      reason = `Resend (${res.status}). ${rejection(res.status, body?.message)}`;
    }
  } catch {
    /* No reenviar ante una entrega incierta. */
  }
  await coll.updateOne(filter, { $set: { [field]: state } });
  return { state, reason };
}
async function dispatch(db, id) {
  const row = await atomic(db, async (opts) => {
    const charts = db.collection("web_charts");
    const now = Date.now();
    const c = await charts.findOne(
      {
        _id: id,
        archived: { $ne: true },
        "plan.active": 1,
        "plan.live": +live(),
        "plan.due": { $lte: now },
      },
      opts,
    );
    if (!c) return;
    const { period, due, remind } = c.plan,
      step = period * day;
    await charts.updateOne(
      { _id: id },
      {
        $set: { "plan.due": due + (Math.floor((now - due) / step) + 1) * step },
      },
      opts,
    );
    return issue(db, id, live() ? "Email" : "Simulación", opts, remind);
  });
  if (row && live()) await deliver(db, row);
}
export async function tick(db) {
  const now = Date.now();
  for await (const c of db
    .collection("web_charts")
    .find(
      { "plan.active": 1, "plan.live": +live(), "plan.due": { $lte: now } },
      { projection: { _id: 1 } },
    )
    .sort({ "plan.due": 1 })
    .limit(10))
    await dispatch(db, c._id);
  const invites = db.collection("web_invites");
  for (let i = 0; i < 10; i++) {
    const row = await invites.findOneAndUpdate(
      {
        kind: live() ? "Email" : "Simulación",
        state: "Pendiente",
        remindAt: { $lte: now },
        expires: { $gt: now },
      },
      {
        $unset: { remindAt: 1 },
        $set: { reminder: live() ? "Enviando" : "Enviado" },
      },
      { returnDocument: "after" },
    );
    if (!row) break;
    if (live()) await deliver(db, row, true);
  }
  return { ok: true };
}
