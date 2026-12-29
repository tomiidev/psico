import test from "node:test";
import assert from "node:assert/strict";
import rules from "../src/domain/followup.cjs";
import { sendRegistration } from "../src/infrastructure/mail/resend.mjs";
test("el vencimiento salta períodos completos sin deriva", () => {
  const week = 7 * 86400000;
  for (const now of [0, week - 1, week, 2 * week + 1])
    assert.equal(rules.nextDue(0, 7, now), (Math.floor(now / week) + 1) * week);
});
test("un envío incierto no se repite", async () => {
  for (const [status, state] of [
    [0, "Verificar envío"],
    [503, "Verificar envío"],
    [429, "Error de envío"],
    [200, "Pendiente"],
  ]) {
    let calls = 0;
    const result = await sendRegistration(
      {
        recipient: "a@example.invalid",
        url: "https://example.invalid",
        expires: 0,
        key: "test",
      },
      async () => {
        calls++;
        if (!status) throw Error("timeout");
        return new Response(null, { status });
      },
    );
    assert.equal(calls, 1);
    assert.equal(result.state, state);
  }
});

import { deliverClaim, runSchedule } from "../src/application/delivery.mjs";
test("suspensión entre reserva y envío cancela sin llamar al proveedor", async () => {
  const states = [];
  await deliverClaim(
    {},
    {
      patient: () => ({}),
      pending: () => true,
      enabled: () => false,
      send: assert.fail,
      settle: (s) => states.push(s),
    },
  );
  assert.deepEqual(states, ["Cancelado"]);
});
test("cron de un consultorio suspendido no consume reservas", async () => {
  assert.deepEqual(await runSchedule({ enabled: () => false }, 0, true), {
    ok: true,
  });
});

import { runCron } from "../src/application/delivery.mjs";
test("cron respeta suspensión de titulares y miembros", async () => {
  const seen = [];
  await runCron({
    primary: { tenantId: "a" },
    suspended: () => ["a"],
    members: () => [{ tenantId: "a" }, { tenantId: "b" }],
    tick: (m) => seen.push(m.tenantId),
  });
  assert.deepEqual(seen, ["b"]);
});

import { savePlan, respond } from "../src/application/survey.mjs";
test("el envío inmediato se inicia después de confirmar el plan", async () => {
  const steps = [];
  const command = {
    id: "a",
    email: "test@example.invalid",
    period: 7,
    remind: false,
    active: true,
    due: 0,
    confirmLive: true,
    contactConsent: true,
  };
  await savePlan(command, true, {
    async transaction(work) {
      const result = await work({
        activeChart: () => ({ email: "anterior" }),
        cancel: () => steps.push("cancel"),
        clearReminders: () => steps.push("clear"),
        save: () => steps.push("save"),
      });
      steps.push("commit");
      return result;
    },
    dispatch: () => steps.push("send"),
  });
  assert.deepEqual(steps, ["cancel", "clear", "save", "commit", "send"]);
});
test("una encuesta inválida no consume el enlace", async () => {
  assert.equal(
    await respond(
      { submit: true, answers: [] },
      { enabled: () => true, activeChart: () => true, consume: assert.fail },
    ),
    "invalid",
  );
});

test("la entrega cancelada no sobreescribe un estado tomado por otro proceso", async () => {
  let state = "Reemplazado";
  const result = await deliverClaim(
    { again: true },
    {
      patient: () => ({}),
      pending: () => false,
      enabled: assert.fail,
      send: assert.fail,
      settle: (next) => {
        if (state === "Enviando") state = next;
      },
    },
  );
  assert.equal(result.state, "Cancelado");
  assert.equal(state, "Reemplazado");
});
