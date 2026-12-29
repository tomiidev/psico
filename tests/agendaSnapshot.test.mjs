import test from "node:test";
import assert from "node:assert/strict";
import agenda from "../src/application/agendaSnapshot.cjs";
test("dos reservas con la misma revisión solo aplican una vez", () => {
  const state = { version: 1, next: 1, rows: [] };
  const data = {
    id: "PAC-A",
    revision: 1,
    action: "create",
    minutes: 45,
    start: Date.UTC(2026, 1, 2, 15),
    period: 0,
    count: 1,
  };
  const apply = () =>
    agenda.applyChange(
      state,
      data,
      () => "serie",
      () => Date.UTC(2026, 1, 1),
    );
  assert.equal(apply().affected, 1);
  const saved = structuredClone(state);
  assert.ok(apply().error);
  assert.deepEqual(state, saved);
});
