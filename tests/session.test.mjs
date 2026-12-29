import test from "node:test";
import assert from "node:assert/strict";
import { resolveSession } from "../src/application/session.mjs";
import { validSubscription } from "../src/domain/subscription.mjs";
test("la sesión exige identidad y cuenta vigentes", async () => {
  const member = { professionalId: "p", role: "owner", tenantId: "a" };
  const row = {
    professionalId: "p",
    username: "u",
    account: "current",
    expires: 42,
  };
  const ports = {
    identity: () => member,
    enabled: () => true,
    fingerprint: () => "current",
  };
  assert.deepEqual(await resolveSession(row, ports), {
    ...member,
    username: "u",
    expires: 42,
  });
  for (const change of [
    { identity: () => null },
    { enabled: () => false },
    { fingerprint: () => "old" },
    { identity: () => ({ ...member, professionalId: "other" }) },
  ])
    assert.equal(await resolveSession(row, { ...ports, ...change }), null);
});
test("suscripción valida el día real de renovación", () => {
  const data = { name: "A", status: "trial", renewal: "2028-02-29" };
  assert.ok(validSubscription(data));
  assert.equal(validSubscription({ ...data, renewal: "2027-02-29" }), false);
});

import { manageAccount } from "../src/application/manageAccount.mjs";
test("suspender revoca sesiones y registra la operación dentro de la transacción", async () => {
  const calls = [];
  const result = await manageAccount(
    {
      action: "subscription",
      tenantId: "default",
      name: "Centro",
      planId: "",
      renewal: "",
      status: "suspended",
    },
    "admin",
    {
      primary: { tenantId: "default", professionalId: "owner" },
      now: () => 0,
      transaction: (work) =>
        work({
          saveTenant: () => calls.push("saved"),
          professionals: () => ["b"],
          revoke: (ids) => calls.push(ids),
          log: (entry) => calls.push(entry.actor),
        }),
    },
  );
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(calls, ["saved", ["b", "owner"], "admin"]);
});

import { authenticate } from "../src/application/session.mjs";
test("una cuenta suspendida no inicia sesión ni crea agenda", async () => {
  const result = await authenticate(
    { username: " User ", password: "test" },
    {
      allow: (name) => name === "user",
      identity: () => ({ account: {} }),
      verify: () => true,
      enabled: () => false,
      ensureAgenda: assert.fail,
      issue: assert.fail,
    },
  );
  assert.deepEqual(result, { error: "invalid" });
});
