import { manageAccount } from "../../application/manageAccount.mjs";
import { randomUUID } from "node:crypto";
import access from "../http/access.cjs";
import { atomic, initialAccount } from "./cloud.mjs";
import { primary } from "./workspace.mjs";

const initialUser = () => initialAccount().username ?? "profesional";
const fields = { tenantId: 1, professionalId: 1, active: 1, role: 1 };
export async function directory(db) {
  const members = await db
    .collection("web_members")
    .find({}, { projection: fields })
    .sort({ _id: 1 })
    .toArray();
  members.unshift({ ...primary, _id: initialUser(), active: true });
  const tenants = new Map();
  for (const m of members)
    if (!tenants.has(m.tenantId) || m.role === "owner")
      tenants.set(m.tenantId, {
        _id: m.tenantId,
        name: m.tenantId === "default" ? "Consultorio inicial" : m._id,
        status: "active",
        planId: "",
        renewal: "",
      });
  for await (const t of db
    .collection("web_tenants")
    .find({}, { projection: { name: 1, status: 1, planId: 1, renewal: 1 } }))
    tenants.set(t._id, t);
  const plans = await db
    .collection("web_plans")
    .find({}, { projection: { name: 1, price: 1 } })
    .sort({ name: 1 })
    .toArray();
  return { members, tenants: [...tenants.values()], plans };
}

export function manage(db, data, actor) {
  const members = db.collection("web_members"),
    plans = db.collection("web_plans");
  return manageAccount(data, actor, {
    primary,
    initialUser,
    enroll: (username) => access.enroll(username),
    newId: randomUUID,
    now: () => new Date(),
    transaction: (work) =>
      atomic(db, (opts) =>
        work({
          async savePlan(id, name, price, upsert) {
            const r = await plans.updateOne(
              { _id: id },
              { $set: { name, price } },
              { ...opts, upsert },
            );
            return r.matchedCount || r.upsertedCount;
          },
          hasMembers: (tenantId) => members.findOne({ tenantId }, opts),
          hasPlan: (id) => plans.findOne({ _id: id }, opts),
          saveTenant: (id, fields) =>
            db
              .collection("web_tenants")
              .updateOne(
                { _id: id },
                { $set: fields },
                { ...opts, upsert: true },
              ),
          professionals: (tenantId) =>
            members
              .find(
                { tenantId },
                { ...opts, projection: { professionalId: 1 } },
              )
              .map((m) => m.professionalId)
              .toArray(),
          revoke: (ids) =>
            db
              .collection("web_auth")
              .updateMany(
                { _id: { $in: ids } },
                { $unset: { digest: 1, expires: 1 } },
                opts,
              ),
          async toggle(tenantId, professionalId, active) {
            const r = await members.updateOne(
              { tenantId, professionalId },
              { $set: { active } },
              opts,
            );
            return r.matchedCount;
          },
          add: ({ username, ...member }) =>
            members.insertOne({ _id: username, ...member }, opts),
          log: (entry) => db.collection("web_admin_log").insertOne(entry, opts),
        }),
      ),
  });
}
