import { validSubscription, label } from "../domain/subscription.mjs";
const validId = (value) =>
  typeof value === "string" && /^[a-z0-9_-]{1,64}$/.test(value);
export async function manageAccount(
  data,
  actor,
  { primary, initialUser, enroll, newId, transaction, now },
) {
  const { action, name, price, status, renewal, planId } = data;
  const tenantId = action === "create" ? newId() : data.tenantId;
  const invalid = { error: "Revisá los datos ingresados." };
  let credentials;
  if (action === "create" || action === "add") {
    if (typeof data.username !== "string") return invalid;
    const username = data.username.trim().toLowerCase();
    if (!/^[a-z0-9._@-]{1,80}$/.test(username) || username === initialUser())
      return { error: "Usuario inválido o reservado." };
    credentials = await enroll(username);
  }
  return transaction(async (repo) => {
    let target = tenantId;
    if (action === "plan") {
      if (
        !label(name) ||
        !Number.isSafeInteger(price) ||
        price < 0 ||
        price > 100000000
      )
        return invalid;
      target = data.id || newId();
      if (!validId(target)) return invalid;
      if (!(await repo.savePlan(target, name.trim(), price, !data.id)))
        return invalid;
    } else {
      if (!validId(tenantId)) return invalid;
      if (
        action !== "create" &&
        tenantId !== primary.tenantId &&
        !(await repo.hasMembers(tenantId))
      )
        return invalid;
      if (action === "create" || action === "subscription") {
        if (
          !validSubscription(data) ||
          (planId !== "" && (!validId(planId) || !(await repo.hasPlan(planId))))
        )
          return invalid;
        await repo.saveTenant(tenantId, {
          name: name.trim(),
          status,
          planId,
          renewal,
        });
        if (status === "suspended") {
          const ids = await repo.professionals(tenantId);
          if (tenantId === primary.tenantId) ids.push(primary.professionalId);
          await repo.revoke(ids);
        }
      } else if (action === "toggle") {
        if (!validId(data.id) || typeof data.active !== "boolean")
          return invalid;
        if (!(await repo.toggle(tenantId, data.id, data.active)))
          return invalid;
        await repo.revoke([data.id]);
      } else if (action !== "add") return invalid;
      if (credentials) {
        const { account } = credentials;
        await repo.add({
          username: account.username,
          tenantId,
          professionalId: newId(),
          account,
          active: true,
          role: action === "create" ? "owner" : "clinician",
        });
      }
    }
    await repo.log({
      actor,
      at: now(),
      action,
      target,
      subject:
        credentials?.account.username ?? (action === "toggle" ? data.id : null),
    });
    return credentials
      ? {
          password: credentials.password,
          username: credentials.account.username,
        }
      : { ok: true };
  });
}
