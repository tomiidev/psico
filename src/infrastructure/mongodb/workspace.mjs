export const primary = Object.freeze({
  tenantId: "default",
  professionalId: "professional",
  role: "owner",
});
export const clinicalCollections = Object.freeze([
  "web_charts",
  "web_agenda",
  "web_files",
  "web_invites",
  "web_receipts",
  "web_audit",
  "web_programs",
]);
const workspaces = new WeakSet();
export function requireWorkspace(db) {
  if (!workspaces.has(db)) throw Error("Se requiere un contexto clínico");
}
export function validScope({ tenantId, professionalId }) {
  return (
    [tenantId, professionalId].every(
      (v) => typeof v === "string" && /^[a-z0-9_-]{1,64}$/.test(v),
    ) &&
    (professionalId !== primary.professionalId || tenantId === primary.tenantId)
  );
}
export async function enabled(db, scope) {
  if (!validScope(scope)) return false;
  const { tenantId, professionalId } = scope;
  const org = await db
    .collection("web_tenants")
    .findOne({ _id: tenantId }, { projection: { status: 1 } });
  if (org && !["active", "trial"].includes(org.status)) return false;
  if (professionalId === primary.professionalId) return true;
  const member = await db
    .collection("web_members")
    .findOne(
      {
        tenantId,
        professionalId,
        active: true,
        role: { $in: ["owner", "clinician"] },
      },
      { projection: { role: 1 } },
    );
  if (!member) return false;
  // Consultorios creados por la CLI antes del panel tienen titular sin documento de suscripción.
  return (
    !!org ||
    tenantId === primary.tenantId ||
    member.role === "owner" ||
    !!(await db
      .collection("web_members")
      .findOne({ tenantId, role: "owner" }, { projection: { _id: 1 } }))
  );
}
function checked(update) {
  if (
    Array.isArray(update) ||
    Object.entries(update).some(
      ([op, fields]) =>
        !["$inc", "$set", "$unset", "$setOnInsert"].includes(op) ||
        Object.keys(fields).some((k) =>
          ["tenantId", "professionalId", "_id"].includes(k.split(".")[0]),
        ),
    )
  )
    throw Error("Actualización fuera de alcance");
  return update;
}

// Expose only the Mongo operations used by the clinical repositories.
export function workspace(db, { tenantId, professionalId }) {
  if (!validScope({ tenantId, professionalId }))
    throw Error("Identidad inválida");
  const scope = { tenantId, professionalId };
  const bind = (value) => ({ ...value, ...scope });
  const scoped = {
    enabled: () => enabled(db, scope),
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
        updateOne: (q, u, o) => target.updateOne(bind(q), checked(u), o),
        updateMany: (q, u, o) => target.updateMany(bind(q), checked(u), o),
        findOneAndUpdate: (q, u, o) =>
          target.findOneAndUpdate(bind(q), checked(u), o),
      };
    },
    programLibrary() {
      const target = db.collection("web_program_library");
      return {
        find: (query, options) => target.find(query, options),
        findOne: (query, options) => target.findOne(query, options),
      };
    },
  };
  workspaces.add(scoped);
  return Object.freeze(scoped);
}
