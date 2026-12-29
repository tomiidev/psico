export const primary = Object.freeze({
  tenantId: "default",
  professionalId: "professional",
  role: "owner",
});
export const clinicalCollections = [
  "web_charts",
  "web_agenda",
  "web_files",
  "web_invites",
  "web_receipts",
  "web_audit",
];

// Expose only the Mongo operations used by the clinical repositories.
export function workspace(db, { tenantId, professionalId }) {
  if (
    ![tenantId, professionalId].every(
      (v) => typeof v === "string" && /^[a-z0-9_-]{1,64}$/.test(v),
    )
  )
    throw Error("Identidad inválida");
  const scope = { tenantId, professionalId };
  const bind = (value) => ({ ...value, ...scope });
  return {
    client: db.client,
    ...scope,
    agendaId:
      professionalId === primary.professionalId ? "main" : professionalId,
    collection(name) {
      if (!clinicalCollections.includes(name))
        throw Error("Colección fuera de alcance");
      const target = db.collection(name);
      return {
        find: (q, o) => target.find(bind(q), o),
        findOne: (q, o) => target.findOne(bind(q), o),
        insertOne: (row, o) => target.insertOne(bind(row), o),
        replaceOne: (q, row, o) => target.replaceOne(bind(q), bind(row), o),
        updateOne: (q, u, o) => target.updateOne(bind(q), u, o),
        updateMany: (q, u, o) => target.updateMany(bind(q), u, o),
        findOneAndUpdate: (q, u, o) => target.findOneAndUpdate(bind(q), u, o),
      };
    },
  };
}
