import { randomUUID } from "node:crypto";
import access from "../http/access.cjs";
import { atomic, initialAccount } from "./cloud.mjs";
import { primary } from "./workspace.mjs";

const initialUser = () => initialAccount().username ?? "profesional";
const fields = { tenantId: 1, professionalId: 1, active: 1, role: 1 };
const validId = (value) =>
  typeof value === "string" && /^[a-z0-9_-]{1,64}$/.test(value);
const label = (value) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 80;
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

export async function manage(db, data, actor) {
  const { action, name, price, status, renewal, planId } = data;
  const tenantId = action === "create" ? randomUUID() : data.tenantId;
  const members = db.collection("web_members"),
    tenants = db.collection("web_tenants"),
    plans = db.collection("web_plans");
  const invalid = { error: "Revisá los datos ingresados." };
  let credentials;
  if (action === "create" || action === "add") {
    if (typeof data.username !== "string") return invalid;
    const username = data.username.trim().toLowerCase();
    if (!/^[a-z0-9._@-]{1,80}$/.test(username) || username === initialUser())
      return { error: "Usuario inválido o reservado." };
    credentials = await access.enroll(username);
  }
  return atomic(db, async (opts) => {
    let target = tenantId;
    if (action === "plan") {
      if (
        !label(name) ||
        !Number.isSafeInteger(price) ||
        price < 0 ||
        price > 100000000
      )
        return invalid;
      target = data.id || randomUUID();
      if (!validId(target)) return invalid;
      const saved = await plans.updateOne(
        { _id: target },
        { $set: { name: name.trim(), price } },
        { ...opts, upsert: !data.id },
      );
      if (!saved.matchedCount && !saved.upsertedCount) return invalid;
    } else {
      if (!validId(tenantId)) return invalid;
      if (
        action !== "create" &&
        tenantId !== primary.tenantId &&
        !(await members.findOne({ tenantId }, opts))
      )
        return invalid;
      if (action === "create" || action === "subscription") {
        if (
          !label(name) ||
          !["active", "trial", "suspended"].includes(status) ||
          typeof renewal !== "string" ||
          (renewal &&
            (!/^\d{4}-\d\d-\d\d$/.test(renewal) ||
              !Number.isFinite(Date.parse(renewal)) ||
              new Date(renewal).toISOString().slice(0, 10) !== renewal)) ||
          (planId !== "" &&
            (!validId(planId) || !(await plans.findOne({ _id: planId }, opts))))
        )
          return invalid;
        await tenants.updateOne(
          { _id: tenantId },
          { $set: { name: name.trim(), status, planId, renewal } },
          { ...opts, upsert: true },
        );
        if (status === "suspended") {
          const ids = await members
            .find({ tenantId }, { ...opts, projection: { professionalId: 1 } })
            .map((m) => m.professionalId)
            .toArray();
          if (tenantId === primary.tenantId) ids.push(primary.professionalId);
          await db
            .collection("web_auth")
            .updateMany(
              { _id: { $in: ids } },
              { $unset: { digest: 1, expires: 1 } },
              opts,
            );
        }
      } else if (action === "toggle") {
        if (!validId(data.id) || typeof data.active !== "boolean")
          return invalid;
        const changed = await members.updateOne(
          { tenantId, professionalId: data.id },
          { $set: { active: data.active } },
          opts,
        );
        if (!changed.matchedCount) return invalid;
        await db
          .collection("web_auth")
          .updateOne(
            { _id: data.id },
            { $unset: { digest: 1, expires: 1 } },
            opts,
          );
      } else if (action !== "add") return invalid;
      if (credentials) {
        const { account } = credentials;
        await members.insertOne(
          {
            _id: account.username,
            tenantId,
            professionalId: randomUUID(),
            account,
            active: true,
            role: action === "create" ? "owner" : "clinician",
          },
          opts,
        );
      }
    }
    await db
      .collection("web_admin_log")
      .insertOne(
        {
          actor,
          at: new Date(),
          action,
          target,
          subject:
            credentials?.account.username ??
            (action === "toggle" ? data.id : null),
        },
        opts,
      );
    return credentials
      ? {
          password: credentials.password,
          username: credentials.account.username,
        }
      : { ok: true };
  });
}
