import test from "node:test";
import assert from "node:assert/strict";
import routines from "../src/domain/routine.cjs";
import { trajectory } from "../src/domain/clinical.mjs";
import { DAY } from "../src/domain/calendar.mjs";

const input = {
  wake: "07:00",
  start: "09:00",
  meal: "13:00",
  bed: "00:00",
  wakeDays: 7,
  startDays: 7,
  mealDays: 7,
  bedDays: 7,
  activity: 0,
  naps: 7,
};

test("Regularidad valida horarios y días y excluye las preguntas de contexto", () => {
  assert.equal(routines.scoreRoutine(input).score, 100);
  for (const bad of [
    { bed: "24:00" },
    { activity: 8 },
    { naps: -1 },
    { wakeDays: 1.5 },
    { score: 99 },
    { mealDays: null },
  ]) {
    assert.equal(routines.scoreRoutine({ ...input, ...bad }), null);
  }
});

test("El filtro distingue regularidad cero de una encuesta sin rutinas", () => {
  const now = Date.now();
  const routine = routines.scoreRoutine({
    ...input,
    wakeDays: 0,
    startDays: 0,
    mealDays: 0,
    bedDays: 0,
  });
  const patient = {
    records: [
      { at: now, total: 5 },
      { at: now - 35 * DAY, total: 3, routine },
    ],
  };
  assert.deepEqual(
    trajectory(patient, 4, [], now).data.map((d) => d.regularity),
    [undefined],
  );
  assert.deepEqual(
    trajectory(patient, 8, [], now).data.map((d) => d.regularity),
    [0, undefined],
  );
});
