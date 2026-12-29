import {
  invitation,
  displayState,
  sendSingle,
  deliverClaim,
  reserveDue,
  runSchedule,
} from "../../application/delivery.mjs";
import { clinicalWrite } from "./audit.mjs";
import { sendRegistration } from "../mail/resend.mjs";
import { requireWorkspace, workspace, validScope } from "./workspace.mjs";
import { randomUUID, createHmac } from "node:crypto";
import {
  openStates,
  respond,
  savePlan,
  reviewResponses,
} from "../../application/survey.mjs";
import qr from "qrcode";
import { atomic, origin } from "./cloud.mjs";
import { cancel } from "./charts.mjs";
import { hashToken } from "./responses.mjs";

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
const active = { state: { $in: openStates } };
async function issue(db, id, kind, opts, remind = false) {
  const row = invitation(id, kind, randomUUID(), Date.now(), remind);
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
function reserveInvitation(db, id, route, kind) {
  return clinicalWrite(db, route, { id }, async (opts) => {
    const claim = await db
      .collection("web_charts")
      .updateOne(
        { _id: id, archived: { $ne: true } },
        { $inc: { serial: 1 } },
        opts,
      );
    if (claim.matchedCount) return issue(db, id, kind, opts);
  });
}
export async function invite(db, id) {
  requireWorkspace(db);
  const row = await reserveInvitation(db, id, "invite", "QR");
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
  const query = { _id: hashToken(key), expires: { $gt: Date.now() } };
  const invitation = await db
    .collection("web_invites")
    .findOne(query, { projection: { tenantId: 1, professionalId: 1, id: 1 } });
  if (
    !invitation ||
    !validScope(invitation) ||
    typeof invitation.id !== "string"
  )
    return 410;
  const owner = workspace(db, invitation);
  const coll = owner.collection("web_invites");
  query.id = invitation.id;
  const outcome = await respond(
    { submit, answers, input },
    {
      enabled: owner.enabled,
      activeChart: () =>
        owner
          .collection("web_charts")
          .findOne(
            { _id: invitation.id, archived: { $ne: true } },
            { projection: { _id: 1 } },
          ),
      async consume(response) {
        const saved = await coll.updateOne(
          { ...query, ...active },
          { $set: response, $unset: { remindAt: 1, nonce: 1 } },
        );
        return saved.modifiedCount;
      },
      state: async () =>
        (await coll.findOne(query, { projection: { state: 1 } }))?.state,
    },
  );
  return { expired: 410, invalid: 422, saved: 201, used: 409, available: 200 }[
    outcome
  ];
}
export async function results(db, patientId) {
  requireWorkspace(db);
  const out = {};
  for await (const { _id, id, answers, total, at, reviewed, routine } of db
    .collection("web_invites")
    .find({ state: "Respondido", ...(patientId ? { id: patientId } : {}) })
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
  requireWorkspace(db);
  return clinicalWrite(db, "review", { id }, (opts) => {
    const coll = db.collection("web_invites");
    const query = (ids) => ({ id, _id: { $in: ids }, state: "Respondido" });
    return reviewResponses(keys, {
      count: async (ids) =>
        (
          await coll
            .find(query(ids), { ...opts, projection: { _id: 1 } })
            .toArray()
        ).length,
      mark: (ids) =>
        coll.updateMany(
          { ...query(ids), reviewed: { $exists: false } },
          { $set: { reviewed: { at: new Date(), by: db.professionalId } } },
          opts,
        ),
    });
  });
}
export async function snapshot(db) {
  requireWorkspace(db);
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
    const state = displayState(row, Date.now());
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
  requireWorkspace(db);
  const charts = db.collection("web_charts");
  return savePlan(data, live(), {
    transaction: (work) =>
      clinicalWrite(db, "plan", { id: data.id }, (opts) =>
        work({
          activeChart: (id) =>
            charts.findOne({ _id: id, archived: { $ne: true } }, opts),
          cancel: (id) => cancel(db, id, opts),
          clearReminders: (id) =>
            db
              .collection("web_invites")
              .updateMany({ id }, { $unset: { remindAt: 1 } }, opts),
          save: (id, email, plan) =>
            charts.updateOne({ _id: id }, { $set: { email, plan } }, opts),
        }),
      ),
    dispatch: (id) => dispatch(db, id),
  });
}
export async function sendOnce(db, data) {
  requireWorkspace(db);
  const real = live();
  if (real && data.contactConsent !== true) return;
  return sendSingle(data, real, {
    reserve: (id) => reserveInvitation(db, id, "once", "Correo único"),
    deliver: (row, email) => deliver(db, row, false, email),
  });
}
async function deliver(db, row, again = false, recipient) {
  const coll = db.collection("web_invites");
  const field = again ? "reminder" : "state";
  const filter = {
    _id: row._id,
    [field]: "Enviando",
    ...(again ? { state: "Pendiente" } : {}),
  };
  return deliverClaim(
    {
      recipient,
      again,
      url: link(row),
      key: row.nonce + "-" + field,
      expires: row.expires,
    },
    {
      patient: () =>
        db.collection("web_charts").findOne(
          {
            _id: row.id,
            ...(recipient || !live()
              ? {}
              : {
                  "plan.active": 1,
                  "plan.live": 1,
                  "plan.contactConsent": 1,
                }),
            archived: { $ne: true },
          },
          { projection: { email: 1 } },
        ),
      pending: () => coll.findOne(filter),
      enabled: db.enabled,
      send: sendRegistration,
      settle: (state) =>
        coll.updateOne(filter, {
          $set: { [field]: state },
          $unset: again
            ? { reminderStarted: 1 }
            : state === "Cancelado"
              ? { remindAt: 1 }
              : {},
        }),
    },
  );
}

async function dispatch(db, id) {
  const real = live();
  const row = await atomic(db, (opts) => {
    const charts = db.collection("web_charts");
    return reserveDue(id, Date.now(), real, {
      async due(id, now, real) {
        const c = await charts.findOne(
          {
            _id: id,
            archived: { $ne: true },
            "plan.active": 1,
            "plan.live": +real,
            "plan.due": { $lte: now },
            ...(real ? { "plan.contactConsent": 1 } : {}),
          },
          opts,
        );
        return c?.plan;
      },
      advance: (id, due) =>
        charts.updateOne({ _id: id }, { $set: { "plan.due": due } }, opts),
      issue: (id, kind, remind) => issue(db, id, kind, opts, remind),
    });
  });
  if (row && real) await deliver(db, row);
}

export async function tick(db) {
  requireWorkspace(db);
  const invites = db.collection("web_invites");
  return runSchedule(
    {
      enabled: db.enabled,
      async reconcile(cutoff) {
        await invites.updateMany(
          { state: "Enviando", created: { $lt: cutoff } },
          { $set: { state: "Verificar envío" } },
        );
        await invites.updateMany(
          {
            reminder: "Enviando",
            $or: [
              { reminderStarted: { $lt: cutoff } },
              { reminderStarted: { $exists: false } },
            ],
          },
          {
            $set: { reminder: "Verificar envío" },
            $unset: { reminderStarted: 1 },
          },
        );
      },
      dueIds: (now, real) =>
        db
          .collection("web_charts")
          .find(
            {
              "plan.active": 1,
              "plan.live": +real,
              "plan.due": { $lte: now },
              ...(real ? { "plan.contactConsent": 1 } : {}),
            },
            { projection: { _id: 1 } },
          )
          .sort({ "plan.due": 1 })
          .limit(10)
          .map((c) => c._id),
      dispatch: (id) => dispatch(db, id),
      claimReminder: (now, real) =>
        invites.findOneAndUpdate(
          {
            kind: real ? "Email" : "Simulación",
            state: "Pendiente",
            remindAt: { $lte: now },
            expires: { $gt: now },
          },
          {
            $unset: { remindAt: 1 },
            $set: real
              ? { reminder: "Enviando", reminderStarted: now }
              : { reminder: "Enviado" },
          },
          { returnDocument: "after" },
        ),
      remind: (row) => deliver(db, row, true),
    },
    Date.now(),
    live(),
  );
}
