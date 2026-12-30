import { isDeepStrictEqual } from "node:util";

const str = { bsonType: "string" };
const num = { bsonType: ["int", "long", "double"] };
const obj = { bsonType: "object" };
const rows = { bsonType: "array", items: obj };
const date = { bsonType: "date" };

function schema(required, optional = {}) {
  return {
    $jsonSchema: {
      bsonType: "object",
      required: Object.keys(required),
      properties: { ...required, ...optional },
    },
  };
}

export const webModel = {
  web_charts: schema(
    {
      _id: str,
      name: { ...str, minLength: 1 },
      notes: rows,
      docs: rows,
      buffers: obj,
    },
    {
      phone: str,
      birth: str,
      email: str,
      clinical: obj,
      plan: obj,
      archived: { bsonType: "bool" },
      serial: num,
      draft: str,
      noteFields: obj,
    },
  ),
  web_agenda: schema({
    _id: { enum: ["main"] },
    version: num,
    rows,
    next: num,
  }),
  web_invites: schema(
    { _id: str, id: str, kind: str, created: num, expires: num, state: str },
    {
      nonce: str,
      remindAt: num,
      at: num,
      total: num,
      routine: obj,
      answers: { bsonType: "array", items: num },
    },
  ),
  web_files: schema({ _id: str, content: { bsonType: "binData" } }),
  web_receipts: schema({ _id: str, digest: str, result: obj }),
  web_auth: schema(
    { _id: { enum: ["professional"] }, step: num },
    { account: str, digest: str, expires: num, credential: obj, resetDigest: str, resetExpires: num },
  ),
  web_limits: schema({ _id: str, count: num, until: date }),
  web_audit: schema({ at: date, actor: str, route: str }),
  web_programs: schema({
    _id: str,
    type: { enum: ["template", "assignment"] },
    payload: obj,
    updated: num,
  }),
  web_program_library: schema({
    _id: str,
    payload: obj,
    updated: num,
  }),
};

import { primary, clinicalCollections } from "./workspace.mjs";
const previousModel = structuredClone(webModel);
const beforeRoutine = structuredClone(previousModel.web_invites);
delete beforeRoutine.$jsonSchema.properties.routine;
webModel.web_agenda.$jsonSchema.properties._id = str;
webModel.web_auth.$jsonSchema.properties._id = str;
webModel.web_tenants = schema({
  _id: str,
  name: str,
  status: { enum: ["trial", "active", "suspended"] },
  planId: str,
  renewal: str,
});
webModel.web_plans = schema({ _id: str, name: str, price: num });
webModel.web_admin_sessions = schema({
  _id: str,
  key: str,
  digest: str,
  expires: num,
});
webModel.web_admin_log = schema({
  actor: str,
  action: str,
  at: date,
  target: str,
});
webModel.web_members = schema({
  _id: str,
  account: obj,
  tenantId: str,
  professionalId: str,
  role: { enum: ["owner", "clinician"] },
  active: { bsonType: "bool" },
});
webModel.web_professional_profiles = schema({
  _id: str,
  tenantId: str,
  professionalId: str,
  name: str,
  email: str,
});
for (const name of clinicalCollections) {
  const spec = webModel[name].$jsonSchema;
  spec.required.push("tenantId", "professionalId");
  Object.assign(spec.properties, { tenantId: str, professionalId: str });
}

export async function installWebModel(db) {
  const existing = new Map(
    (await db.listCollections().toArray()).map((c) => [c.name, c]),
  );
  const changes = [];
  for (const [name, validator] of Object.entries(webModel)) {
    const prior = existing.get(name);
    const options = {
      validator,
      validationLevel: "strict",
      validationAction: "error",
    };
    if (!prior) {
      changes.push(() => db.createCollection(name, options));
      continue;
    }
    const current = prior.options?.validator ?? {};
    if (
      prior.type !== "collection" ||
      (Object.keys(current).length && !isDeepStrictEqual(current, validator))
    )
      throw Error("Se requiere una migración explícita para " + name);
    if (
      await db
        .collection(name)
        .findOne({ $nor: [validator] }, { projection: { _id: 1 } })
    )
      throw Error("Hay documentos incompatibles en " + name);
    if (
      !Object.keys(current).length ||
      (prior.options?.validationLevel ?? "strict") !== "strict" ||
      (prior.options?.validationAction ?? "error") !== "error"
    )
      changes.push(() => db.command({ collMod: name, ...options }));
  }
  for (const apply of changes) await apply();
  await db
    .collection("web_members")
    .createIndex({ professionalId: 1 }, { unique: true });
  await db.collection("web_auth").createIndex({ digest: 1 });
  for (const name of clinicalCollections)
    await db.collection(name).createIndex({ tenantId: 1, professionalId: 1 });
}
export async function migrateWeb(db) {
  const metadata = await db.listCollections().toArray();
  const changes = [];
  for (const { name, options, type } of metadata) {
    if (!Object.hasOwn(previousModel, name)) continue;
    const current = options?.validator ?? {};
    if (
      type !== "collection" ||
      (Object.keys(current).length &&
        !(
          name === "web_invites" && isDeepStrictEqual(current, beforeRoutine)
        ) &&
        !isDeepStrictEqual(current, previousModel[name]) &&
        !isDeepStrictEqual(current, webModel[name]))
    )
      throw Error("Revisar validador personalizado de " + name);
    const coll = db.collection(name);
    const unassigned = {
      tenantId: { $exists: false },
      professionalId: { $exists: false },
    };
    const clinical = clinicalCollections.includes(name);
    const valid = clinical
      ? [webModel[name], { $and: [unassigned, previousModel[name]] }]
      : [webModel[name]];
    if (await coll.findOne({ $nor: valid }, { projection: { _id: 1 } }))
      throw Error("Datos incompatibles en " + name);
    changes.push(async () => {
      if (clinical)
        await coll.updateMany(unassigned, {
          $set: {
            tenantId: primary.tenantId,
            professionalId: primary.professionalId,
          },
        });
      await db.command({
        collMod: name,
        validator: webModel[name],
        validationLevel: "strict",
        validationAction: "error",
      });
    });
  }
  for (const change of changes) await change();
  await installWebModel(db);
}
