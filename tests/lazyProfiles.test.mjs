import test from "node:test";
import assert from "node:assert/strict";
import createStore from "../src/infrastructure/sqlite/store.cjs";
import { summarizeResults } from "../src/application/resultSummary.mjs";

test("el directorio omite datos personales y contenido de borradores", (t) => {
  const store = createStore("", "", {}, { seedDemo: false });
  t.after(() => store.close());
  const create = (name) =>
    store.update({
      action: "create",
      name,
      email: name + "@example.invalid",
      requestId: crypto.randomUUID(),
    }).id;
  const id = create("Ana");
  create("Juan");
  store.update({
    action: "draft",
    kind: "note",
    id,
    value: { body: "Privado" },
  });
  assert.deepEqual(store.directory()[id], {
    id,
    name: "Ana",
    archived: false,
    hasNoteDraft: true,
  });
  const detail = store.profiles(id);
  assert.deepEqual(Object.keys(detail), [id]);
  assert.equal(detail[id].draft, "Privado");
});

test("el resumen conserva alertas sin enviar las respuestas individuales", () => {
  const records = [1, 2, 3].map((at) => ({
    at,
    total: 5,
    answers: Array(9).fill(at === 1 ? 1 : 0),
    reviewed: at > 1,
  }));
  assert.deepEqual(summarizeResults({ a: records }).a, {
    recent: [
      { at: 2, total: 5, key: undefined },
      { at: 3, total: 5, key: undefined },
    ],
    check: true,
    reviewed: false,
  });
});
