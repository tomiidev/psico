import rules from "../domain/followup.cjs";

// A claim is durable before any external effect. Never retry an uncertain send.
export async function deliverClaim(
  { recipient, again, url, key, expires },
  ports,
) {
  const patient = await ports.patient();
  if (!patient || !(await ports.pending()) || !(await ports.enabled())) {
    await ports.settle("Cancelado");
    return { state: "Cancelado" };
  }
  const result = await ports.send({
    recipient: recipient ?? patient.email,
    again,
    url,
    key,
    expires,
  });
  await ports.settle(result.state);
  return result;
}

export async function reserveDue(id, now, live, repo) {
  const plan = await repo.due(id, now, live);
  if (!plan) return;
  await repo.advance(id, rules.nextDue(plan.due, plan.period, now));
  return repo.issue(id, live ? "Email" : "Simulación", plan.remind);
}

export async function runSchedule(ports, now, live) {
  if (!(await ports.enabled())) return { ok: true };
  await ports.reconcile(now - 120000);
  for await (const id of ports.dueIds(now, live)) await ports.dispatch(id);
  for (let i = 0; i < 10; i++) {
    const row = await ports.claimReminder(now, live);
    if (!row) break;
    if (live) await ports.remind(row);
  }
  return { ok: true };
}

export async function runCron({ primary, suspended, members, tick }) {
  const paused = new Set(await suspended());
  if (!paused.has(primary.tenantId)) await tick(primary);
  for await (const member of members()) {
    if (!paused.has(member.tenantId)) await tick(member);
  }
  return { ok: true };
}

export function invitation(id, kind, nonce, created, remind) {
  return {
    id,
    kind,
    nonce,
    created,
    expires: rules.inviteExpiry(kind, created),
    state:
      kind === "Email" || kind === "Correo único" ? "Enviando" : "Pendiente",
    ...(remind && { remindAt: created + 86400000 }),
  };
}
export function displayState({ state, created, expires }, now) {
  if (state === "Pendiente" && expires <= now) return "Sin respuesta";
  if (state === "Enviando" && created < now - 120000) return "Verificar envío";
  return state;
}
export async function sendSingle(
  { id, email, confirmLive, contactConsent },
  real,
  { reserve, deliver },
) {
  if (!real || confirmLive !== true || !rules.validEmail(email)) return;
  const row = await reserve(id);
  if (row) return deliver(row, email);
}
