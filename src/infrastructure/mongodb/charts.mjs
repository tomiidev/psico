import { randomUUID } from "node:crypto";
import applyProfile from "../../application/updateProfile.cjs";
import planSessions from "../../application/planSessions.cjs";
import { hashToken } from "./responses.mjs";
import { atomic } from "./cloud.mjs";

const current = ({ version, rows }) => ({
  version,
  rows: rows.filter((r) => !r.removed).sort((a, b) => a.start - b.start),
});
export async function calendar(db, data) {
  const agenda = db.collection("web_agenda");
  if (!data) return current(await agenda.findOne({ _id: db.agendaId }));
  return atomic(db, async (opts) => {
    const a = await agenda.findOne({ _id: db.agendaId }, opts);
    const { rows } = a;
    if (
      !(await db
        .collection("web_charts")
        .findOne({ _id: data.id, archived: { $ne: true } }, opts))
    )
      return;
    const plan = planSessions(
      {
        version: () => a.version,
        active: () => current(a).rows,
        removed: (key, id) =>
          rows.filter((r) => r.removed === key && r.id === id),
        find: (id, num) =>
          rows.find((r) => r.num === num && r.id === id && !r.removed),
        following: (first) =>
          rows
            .filter(
              (r) =>
                !r.removed && r.series === first.series && r.seq >= first.seq,
            )
            .sort((x, y) => x.seq - y.seq),
      },
      randomUUID,
    );
    const result = plan(data);
    if (result.error) return { ...current(a), ...result };
    for (const row of result.rows) {
      if (!row.num) rows.push({ ...row, num: a.next++ });
      else
        Object.assign(
          rows.find((r) => r.num === row.num),
          row,
          { removed: result.cancelKey || null },
        );
    }
    a.version++;
    await agenda.replaceOne({ _id: db.agendaId }, a, opts);
    return {
      ...current(a),
      affected: result.rows.length,
      undo: result.cancelKey,
    };
  });
}
export async function profiles(db) {
  const charts = await db
    .collection("web_charts")
    .find(
      {},
      { projection: { plan: 0, serial: 0, tenantId: 0, professionalId: 0 } },
    )
    .toArray();
  return Object.fromEntries(charts.map(({ _id, ...chart }) => [_id, chart]));
}
export async function cancel(db, id, opts, all = false) {
  await db.collection("web_invites").updateMany(
    {
      id,
      ...(all ? {} : { kind: { $ne: "QR" } }),
      state: { $in: ["Pendiente", "Enviando", "Verificar envío"] },
    },
    { $set: { state: "Cancelado" }, $unset: { remindAt: 1 } },
    opts,
  );
}
export function update(db, data) {
  return atomic(db, async (opts) => {
    const { action, requestId } = data;
    const receipts = db.collection("web_receipts"),
      charts = db.collection("web_charts");
    const digest = hashToken(JSON.stringify(data));
    let receiptId;
    if (requestId !== undefined) {
      if (typeof requestId !== "string" || !/^[a-f0-9-]{36}$/.test(requestId))
        return;
      receiptId =
        db.professionalId === "professional"
          ? requestId
          : db.professionalId + ":" + requestId;
      const previous = await receipts.findOne({ _id: receiptId }, opts);
      if (previous)
        return previous.digest === digest ? previous.result : undefined;
    }
    const create = action === "create";
    const c = create
      ? { notes: [], docs: [], buffers: {} }
      : await charts.findOne({ _id: data.id }, opts);
    if (!c || (c.archived && action !== "reactivate")) return;
    let file, result;
    if (action === "archive" || action === "reactivate") {
      const a = await db
        .collection("web_agenda")
        .findOne({ _id: db.agendaId }, opts);
      if (action === "archive") {
        if (
          a.rows.some(
            (r) =>
              r.id === c._id &&
              !r.removed &&
              r.start + r.minutes * 60000 > Date.now(),
          )
        )
          return;
        if (c.plan) c.plan.active = 0;
        await cancel(db, c._id, opts, true);
      }
      await db
        .collection("web_agenda")
        .updateOne({ _id: db.agendaId }, { $inc: { version: 1 } }, opts);
      c.archived = action === "archive";
      result = { id: c._id, archived: c.archived };
    } else if (action === "draft") {
      const fields = {
        note: ["body", "first", "last", "noteDay"],
        clinical: ["reason", "background", "goals", "next"],
        personal: ["name", "email", "phone", "birth"],
      };
      const { kind, value } = data;
      if (
        typeof kind !== "string" ||
        !Object.hasOwn(fields, kind) ||
        !value ||
        typeof value !== "object" ||
        Array.isArray(value)
      )
        return;
      const clean = {};
      for (const k of fields[kind]) {
        const v = value[k] ?? "";
        if (typeof v !== "string" || v.length > (k === "body" ? 30000 : 10000))
          return;
        clean[k] = v;
      }
      if (kind === "note") {
        c.draft = clean.body;
        c.noteFields = clean;
      } else c.buffers[kind] = clean;
      result = { id: c._id };
    } else if (action === "correct") {
      const { body, reason, note, version } = data;
      const n = c.notes.find((x) => x.num === note);
      if (
        !n ||
        n.corrections.length !== version ||
        typeof body !== "string" ||
        !body.trim() ||
        body.length > 30000 ||
        body === n.body ||
        typeof reason !== "string" ||
        !reason.trim() ||
        reason.length > 500
      )
        return;
      result = { at: Date.now(), version: version + 1 };
      n.corrections.push({ ...result, body, reason: reason.trim() });
      n.body = body;
    } else {
      const apply = applyProfile(
        {
          saveIdentity({ id, name, phone, birth, email }) {
            const paused = Boolean(c.plan && c.email !== email);
            if (paused) c.plan.active = 0;
            Object.assign(c, { _id: id, name, phone, birth, email });
            return { id, paused };
          },
          saveHistory({ reason, background, goals, next }) {
            c.clinical = { reason, background, goals, next };
          },
          saveNote({ body, path, day, at }) {
            const num = c.notes.length + 1;
            c.notes.unshift({
              num,
              body,
              original: body,
              corrections: [],
              path,
              sessionDay: day || null,
              at,
            });
            delete c.noteFields;
            delete c.draft;
            return num;
          },
          savePDF({ id, title, content, at }) {
            const num = c.docs.length + 1;
            file = { _id: id + ":" + num, content };
            c.docs.unshift({ num, title, at });
            return num;
          },
        },
        randomUUID,
        (s) => Buffer.from(s, "base64"),
      );
      result = apply(data);
      if (!result) return;
      if (file) {
        if (file.content.length > 3145728) return;
        await db.collection("web_files").insertOne(file, opts);
      }
      if (result.paused) await cancel(db, c._id, opts);
      if (["clinical", "personal"].includes(action)) delete c.buffers[action];
    }
    if (create) await charts.insertOne(c, opts);
    else await charts.replaceOne({ _id: c._id }, c, opts);
    if (requestId)
      await receipts.insertOne({ _id: receiptId, digest, result }, opts);
    return result;
  });
}
