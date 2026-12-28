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
      answers: { bsonType: "array", items: num },
    },
  ),
  web_files: schema({ _id: str, content: { bsonType: "binData" } }),
  web_receipts: schema({ _id: str, digest: str, result: obj }),
  web_auth: schema(
    { _id: { enum: ["professional"] }, step: num },
    { account: str, digest: str, expires: num },
  ),
  web_limits: schema({ _id: str, count: num, until: date }),
  web_audit: schema({ at: date, actor: str, route: str }),
};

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
}
