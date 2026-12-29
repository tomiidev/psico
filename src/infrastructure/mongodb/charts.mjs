import { sidebarPage } from "../../application/sidebar.mjs";
import { changeChart } from "../../application/changeChart.mjs";
import { requireWorkspace } from "./workspace.mjs";
import { randomUUID } from "node:crypto";
import agendaSnapshot from "../../application/agendaSnapshot.cjs";
import { hashToken } from "./responses.mjs";
import { clinicalWrite } from "./audit.mjs";

const { current, applyChange } = agendaSnapshot;
export async function calendar(db, data) {
  requireWorkspace(db);
  const agenda = db.collection("web_agenda");
  if (!data) return current(await agenda.findOne({ _id: db.agendaId }));
  return clinicalWrite(db, "calendar", data, async (opts) => {
    const a = await agenda.findOne({ _id: db.agendaId }, opts);
    if (
      !(await db
        .collection("web_charts")
        .findOne({ _id: data.id, archived: { $ne: true } }, opts))
    )
      return;
    const result = applyChange(a, data, randomUUID);
    if (!result.error) await agenda.replaceOne({ _id: db.agendaId }, a, opts);
    return result;
  });
}
export async function sidebar(db, data) {
  requireWorkspace(db);
  if (typeof data.query !== "string") return;
  if (Number.isInteger(data.group)) {
    const summaries = await directory(db);
    const rows = Object.keys(summaries)
      .sort()
      .map((id) => ({ id, ...summaries[id] }));
    return sidebarPage(rows, data);
  }
  const rows = await db
    .collection("web_charts")
    .find({ archived: { $ne: true } }, { projection: { name: 1 } })
    .sort({ _id: 1 })
    .toArray();
  const pending = new Set();
  if (data.review) {
    for await (const { id } of db
      .collection("web_invites")
      .find(
        { state: "Respondido", reviewed: { $ne: true } },
        { projection: { id: 1 } },
      ))
      pending.add(id);
  }
  return sidebarPage(
    rows.map(({ _id, name }) => ({ id: _id, name })),
    data,
    pending,
  );
}
export async function directory(db) {
  requireWorkspace(db);
  const rows = await db
    .collection("web_charts")
    .find(
      {},
      {
        projection: {
          name: 1,
          archived: 1,
          hasNoteDraft: { $ne: [{ $ifNull: ["$draft", ""] }, ""] },
          hasBuffer: {
            $gt: [
              { $size: { $objectToArray: { $ifNull: ["$buffers", {}] } } },
              0,
            ],
          },
          hasNotes: { $gt: [{ $size: { $ifNull: ["$notes", []] } }, 0] },
        },
      },
    )
    .toArray();
  return Object.fromEntries(rows.map(({ _id, ...summary }) => [_id, summary]));
}
export async function readProfile(db, data) {
  requireWorkspace(db);
  if (data.duplicates) {
    const { default: identity } = await import("../../domain/identity.cjs");
    const rows = await db
      .collection("web_charts")
      .find({}, { projection: { name: 1, email: 1, phone: 1 } })
      .toArray();
    return identity.duplicateFields(
      rows.map(({ _id, ...fields }) => ({ ...fields, id: _id })),
      data.duplicates,
      data.id,
    );
  }
  if (data.id === undefined) return sidebar(db, data);
  return db.collection("web_charts").findOne(
    { _id: data.id },
    {
      projection: {
        _id: 0,
        plan: 0,
        serial: 0,
        tenantId: 0,
        professionalId: 0,
      },
    },
  );
}
export async function profiles(db) {
  requireWorkspace(db);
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
  requireWorkspace(db);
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
  requireWorkspace(db);
  return clinicalWrite(db, "profile", data, async (opts) => {
    const charts = db.collection("web_charts"),
      receipts = db.collection("web_receipts"),
      agenda = db.collection("web_agenda");
    const key = (id) =>
      db.professionalId === "professional" ? id : db.professionalId + ":" + id;
    const digest = hashToken(JSON.stringify(data));
    return changeChart(
      data,
      {
        async receipt(id) {
          const row = await receipts.findOne({ _id: key(id) }, opts);
          return row && { matches: row.digest === digest, result: row.result };
        },
        remember: (id, result) =>
          receipts.insertOne({ _id: key(id), digest, result }, opts),
        async find(id) {
          const row = await charts.findOne({ _id: id }, opts);
          if (!row) return;
          const { _id, ...chart } = row;
          return { ...chart, id: _id };
        },
        agenda: () => agenda.findOne({ _id: db.agendaId }, opts),
        bumpAgenda: () =>
          agenda.updateOne(
            { _id: db.agendaId },
            { $inc: { version: 1 } },
            opts,
          ),
        cancel: (id, all) => cancel(db, id, opts, all),
        attach: ({ id, num, content }) =>
          db
            .collection("web_files")
            .insertOne({ _id: id + ":" + num, content }, opts),
        save({ id, ...chart }, create) {
          const row = { _id: id, ...chart };
          return create
            ? charts.insertOne(row, opts)
            : charts.replaceOne({ _id: id }, row, opts);
        },
      },
      {
        newId: randomUUID,
        decode: (s) => Buffer.from(s, "base64"),
        maxFileBytes: 3145728,
      },
    );
  });
}

/** Returns null for a missing chart, including charts outside this workspace. */
export async function contact(db, id) {
  requireWorkspace(db);
  const chart = await db
    .collection("web_charts")
    .findOne({ _id: id }, { projection: { _id: 0, email: 1 } });
  return chart && { email: chart.email };
}

export function attachment(db, id, num) {
  requireWorkspace(db);
  return db
    .collection("web_files")
    .findOne({ _id: id + ":" + num }, { projection: { content: 1 } });
}
