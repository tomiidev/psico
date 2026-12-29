const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  create = require("../../src/infrastructure/sqlite/store.cjs");
const dir = fs.mkdtempSync(
  require("node:path").join(require("node:os").tmpdir(), "pulso-"),
);
const open = () => create("http://localhost", dir, {});
(async () => {
  let store = open();
  const now = Date.now(),
    day = 86400000;
  const plan = {
    id: "PAC-014",
    due: now,
    email: "test@example.invalid",
    period: 14,
    remind: true,
    active: true,
  };
  assert(store.plan(plan));
  await store.tick(now - 1);
  assert.equal(store.snapshot().history.length, 0);
  await store.tick(now);
  await store.tick(now + day);
  assert.equal(store.snapshot().history[0].reminder, "Enviado");
  const token = store.snapshot().history[0].url.split("#")[1];
  assert(store.submit(token, Array(9).fill(2)));
  assert(!store.submit(token, Array(9).fill(1)));
  store.close();
  store = open();
  assert.equal(store.results()[plan.id][0].total, 18);
  await store.tick(now + 14 * day);
  assert.equal(store.snapshot().history.length, 2);
  assert(
    store.submit(
      store.snapshot().history[0].url.split("#")[1],
      Array(9).fill(0),
    ),
  );
  await store.tick(now + 15 * day);
  assert.equal(store.snapshot().history[0].reminder, null);
  assert.deepEqual(
    store.results()[plan.id].map((r) => r.total),
    [18, 0],
  );
  store.plan({ ...plan, active: false });
  await store.tick(now + 29 * day);
  assert.equal(store.snapshot().history.length, 2);
  const old = store.issue(plan.id, "QR", now);
  const qr = store.issue(plan.id, "QR", now + 365 * day);
  const later = now + 730 * day;
  const answers = Array(9).fill(1);
  assert.equal(store.lookup(old).state, "Reemplazado");
  assert(!store.submit(old, answers, later));
  assert(store.submit(qr, answers, later));
  assert(!store.submit(qr, answers, later));
  store.close();
  for (const file of ["directorio.sqlite", "seguimientos.sqlite"])
    fs.unlinkSync(dir + "/" + file);
  fs.rmdirSync(dir);
  console.log("OK persistencia, recordatorio, recurrencia, pausa y duplicados");
})();
