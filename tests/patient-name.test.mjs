import test from "node:test";
import assert from "node:assert/strict";
import { initials, matchesPatient } from "../src/domain/patient.mjs";
import { consultation } from "../src/application/consultation.mjs";

test("una ficha parcial conserva el código sin inventar un nombre", async () => {
  for (const name of [undefined, null, "   ", 42]) {
    assert.equal(initials(name), "—");
  }
  assert.equal(initials(" Ana   María Pérez "), "AM");
  const api = consultation(
    async (path) =>
      path === "profiles"
        ? { "PAC-A": { name: null }, "PAC-B": { notes: [] } }
        : {},
    [{ id: "PAC-A", notes: [] }],
    { "PAC-A": "Ana María" },
  );
  const { cases } = await api.load();
  assert.equal(cases[0].name, "Ana María");
  assert.equal(cases[1].name, "");
  assert.ok(matchesPatient(cases[1], "pac-b"));
  assert.ok(!matchesPatient(cases[1], "undefined"));
});
