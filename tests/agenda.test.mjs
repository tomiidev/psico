import test from "node:test";
import assert from "node:assert/strict";
import { matchesPatient } from "../src/domain/patient.mjs";
import { listAppointments } from "../src/application/listAppointments.mjs";
import { demoAppointments } from "../src/infrastructure/demo/appointments.mjs";

test("busca por nombre sin tildes y por código", () => {
  const patient = { name: "Lucía Pereira", id: "PAC-014" };
  assert.ok(matchesPatient(patient, " lucia "));
  assert.ok(matchesPatient(patient, "pac-014"));
  assert.equal(matchesPatient(patient, "028"), false);
});

test("ordena sin alterar el repositorio", async () => {
  const rows = Object.freeze([{ time: "12:00" }, { time: "09:00" }]);
  const result = await listAppointments(
    { forDay: async () => rows },
    "2026-12-22",
  );
  assert.equal(result[0].time, "09:00");
});

test("limita la demo al día previsto y excluye notas y mediciones", async () => {
  assert.deepEqual(await demoAppointments.forDay("2026-12-23"), []);
  const rows = await demoAppointments.forDay("2026-12-22");
  assert.equal(rows.length, 6);
  for (const { time, patient, ...rest } of rows) {
    assert.deepEqual(rest, {});
    assert.deepEqual(Object.keys(patient).sort(), ["id", "name"]);
    assert.ok(patient.name && time);
  }
});
