const assert = require("node:assert/strict");
const a = require("../../src/infrastructure/sqlite/store.cjs")(
  "",
  "",
  {},
).agenda;
const day = 86400000,
  t = Math.ceil(Date.now() / day) * day + 15 * 3600000 + 60 * day;
const act = (data) =>
  a.change({ id: "PAC-014", revision: a.list().version, ...data });
const create = { action: "create", start: t, minutes: 50, period: 7, count: 4 };
const base = a.list().rows.length;
act({
  ...create,
  id: "PAC-028",
  start: t + 7 * day + 60000,
  period: 0,
  count: 1,
});
assert(act(create).conflict);
assert.equal(a.list().rows.length, base + 1);
const rows = act({ ...create, start: t + 3600000 }).rows.filter(
  (r) => r.series,
);
assert.equal(rows.length, 4);
const move = {
  action: "move",
  num: rows[1].num,
  scope: "one",
  start: t + 9 * day,
  minutes: 40,
};
assert.equal(act(move).affected, 1);
assert.equal(
  act({ ...move, num: rows[2].num, scope: "future", start: t + 16 * day })
    .affected,
  2,
);
assert.equal(
  a.list().rows.find((r) => r.num === rows[3].num).start,
  t + 23 * day,
);
const cancel = act({ action: "cancel", num: rows[2].num, scope: "future" });
assert.equal(cancel.affected, 2);
assert.equal(act({ action: "restore", undo: cancel.undo }).affected, 2);
assert(act({ ...create, revision: 0 }).error);
console.log(
  "OK conflictos, excepción individual, cambio de serie, cancelación y restauración",
);
