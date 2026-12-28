const day = 86400000;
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
        const step = p.period * day;
        const current = planById(p.id);
        if (!current.active || current.due !== p.due || current.live !== +live)
          continue;
        const key = issue(
          p.id,
          live ? "Email" : "Simulación",
          now,
          current.remind,
        );
        reschedule(p.due + (Math.floor((now - p.due) / step) + 1) * step, p.id);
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
