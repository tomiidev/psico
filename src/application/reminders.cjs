const { nextDue } = require("../domain/followup.cjs");
module.exports = function remindersFor({
  live,
  send,
  lookup,
  issue,
  contact,
  settle,
  duePlans,
  planById,
  reschedule,
  reminders,
  claim,
}) {
  async function deliver(key, again) {
    const item = lookup(key);
    const field = again ? "reminder" : "state";
    const plan = planById(item.id);
    if (
      live &&
      (!plan?.active || plan.contactConsent !== 1 || plan.live !== 1)
    ) {
      settle(field, key, "Cancelado");
      return;
    }
    try {
      await send(item, key, again, contact(item.id));
      settle(field, key, again ? "Enviado" : "Pendiente");
    } catch {
      settle(field, key, "Error de envío");
    }
  }
  let busy = false;
  async function tick(now = Date.now()) {
    if (busy) return;
    busy = true;
    try {
      for (const p of duePlans(now)) {
        const current = planById(p.id);
        if (!current.active || current.due !== p.due || current.live !== +live)
          continue;
        const key = issue(
          p.id,
          live ? "Email" : "Simulación",
          now,
          current.remind,
        );
        reschedule(nextDue(p.due, p.period, now), p.id);
        await deliver(key, false);
      }
      for (const { token } of reminders(now)) {
        if (claim(token)) await deliver(token, true);
      }
    } finally {
      busy = false;
    }
  }

  return tick;
};
