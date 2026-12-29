import { test } from "node:test";
import assert from "node:assert/strict";
import rules from "../src/domain/chart.cjs";
test("archivo al terminar la sesión y exclusión de cancelaciones", () => {
  const row = { id: "a", start: 0, minutes: 30 };
  assert.equal(rules.canArchive([row], "a", 1799999), false);
  assert.equal(rules.canArchive([row], "a", 1800000), true);
  assert.ok(rules.canArchive([{ ...row, removed: "x" }], "a", 1));
  assert.ok(rules.canArchive([row], "b", 1));
});
test("borradores filtran campos y las correcciones requieren motivo", () => {
  assert.deepEqual(
    rules.cleanDraft({ kind: "personal", value: { name: "A", role: "owner" } }),
    { name: "A", birth: "", email: "", phone: "" },
  );
  assert.equal(
    rules.cleanDraft({ kind: "note", value: { body: "x".repeat(30001) } }),
    undefined,
  );
  assert.equal(rules.validCorrection({ body: "x", reason: "  " }), false);
});

import { changeChart } from "../src/application/changeChart.mjs";
test("una nota y su recibo se escriben en orden sin depender de Mongo", async () => {
  const chart = { id: "PAC-A", notes: [] },
    calls = [];
  const repo = {
    receipt: () => null,
    find: () => chart,
    save: () => calls.push("chart"),
    remember: () => calls.push("receipt"),
  };
  const data = {
    id: chart.id,
    action: "note",
    body: "Texto",
    path: null,
    requestId: "a".repeat(36),
  };
  const result = await changeChart(data, repo, { now: () => 123 });
  assert.deepEqual(calls, ["chart", "receipt"]);
  assert.deepEqual(result, { num: 1, at: 123 });
  assert.equal(chart.notes[0].original, "Texto");
  repo.receipt = () => ({ matches: false, result });
  assert.equal(await changeChart(data, repo, {}), undefined);
  assert.equal(chart.notes.length, 1);
});

import localChart from "../src/application/localChart.cjs";
test("el archivo local comprueba los turnos dentro de la transacción", () => {
  const calls = [];
  const update = localChart({
    known: () => true,
    transaction: (_, work) => {
      calls.push("begin");
      return work();
    },
    hasOpenSessions: () => {
      calls.push("check");
      return true;
    },
    archive: assert.fail,
  });
  assert.equal(update({ action: "archive", id: "a" }), undefined);
  assert.deepEqual(calls, ["begin", "check"]);
});
