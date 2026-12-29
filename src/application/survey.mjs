import rules from "../domain/followup.cjs";
import routineRules from "../domain/routine.cjs";

export const openStates = ["Pendiente", "Enviando", "Verificar envío"];

export async function respond(
  { answers, input, submit },
  repo,
  now = Date.now,
) {
  if (!(await repo.enabled()) || !(await repo.activeChart())) return "expired";
  if (submit) {
    const routine = routineRules.scoreRoutine(input);
    if ((input !== undefined && !routine) || !rules.validAnswers(answers))
      return "invalid";
    const saved = await repo.consume({
      state: "Respondido",
      at: now(),
      answers,
      ...(routine && { routine }),
      total: answers.reduce((a, b) => a + b, 0),
    });
    if (saved) return "saved";
  }
  const state = await repo.state();
  if (state === "Respondido") return "used";
  return !submit && openStates.includes(state) ? "available" : "expired";
}

export async function savePlan(data, real, ports, now = Date.now) {
  if (
    !rules.validPlan(data, real) ||
    (real && data.active && data.confirmLive !== true)
  )
    return;
  const { id, email, active, remind, contactConsent, due, period } = data;
  const saved = await ports.transaction(async (repo) => {
    const patient = await repo.activeChart(id);
    if (!patient) return;
    if (!active || patient.email !== email || patient.plan?.live !== +real)
      await repo.cancel(id);
    if (!remind) await repo.clearReminders(id);
    await repo.save(id, email, {
      id,
      due,
      period,
      active: +active,
      remind: +remind,
      live: +real,
      contactConsent: +!!contactConsent,
    });
    return { ok: true };
  });
  if (saved && active && due <= now()) await ports.dispatch(id);
  return saved;
}

export async function reviewResponses(keys, repo) {
  if (
    !Array.isArray(keys) ||
    !keys.length ||
    !keys.every((k) => typeof k === "string" && /^[a-f0-9]{64}$/.test(k))
  )
    return;
  const unique = [...new Set(keys)];
  if ((await repo.count(unique)) !== unique.length) return;
  await repo.mark(unique);
  return { ok: true };
}
