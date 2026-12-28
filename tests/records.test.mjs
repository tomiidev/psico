import test from "node:test";
import assert from "node:assert/strict";
import createStore from "../src/infrastructure/sqlite/store.cjs";

test("las correcciones conservan versiones por ficha y el archivo respeta las citas", (t) => {
  const store = createStore("", "", {});
  t.after(() => store.close());
  const create = (name) =>
    store.update({ action: "create", name, email: "", phone: "", birth: "" })
      .id;
  const id = create("Primera"),
    other = create("Otra");
  const value = { body: "Original", first: "Uno", last: "Dos" };
  store.update({ id, action: "draft", kind: "note", value });
  assert.equal(store.profiles()[id].noteFields.first, "Uno");
  const { num } = store.update({
    action: "note",
    id,
    body: value.body,
    path: null,
  });
  assert.equal(store.profiles()[id].draft, undefined);
  const correction = {
    action: "correct",
    id,
    note: num,
    version: 0,
    body: "Nuevo",
    reason: "Aclarar",
  };
  assert.equal(store.update({ ...correction, id: other }), undefined);
  assert.equal(store.update(correction).version, 1);
  assert.equal(store.update(correction), undefined);
  assert.equal(
    store.update({ ...correction, version: 1, body: "Último" }).version,
    2,
  );
  const [note] = store.profiles()[id].notes;
  assert.equal(note.original, "Original");
  assert.equal(note.body, "Último");
  assert.deepEqual(
    note.corrections.map((r) => r.body),
    ["Nuevo", "Último"],
  );
  assert.ok(store.update({ action: "archive", id }).archived);
  assert.equal(
    store.update({ id, action: "draft", kind: "note", value }),
    undefined,
  );
  assert.equal(store.update({ action: "reactivate", id }).archived, false);
  store.agenda.change({
    action: "create",
    id,
    start: Math.ceil(Date.now() / 86400000) * 86400000 + 15 * 3600000,
    minutes: 50,
    count: 1,
    period: 0,
    revision: store.agenda.list().version,
  });
  assert.equal(store.update({ action: "archive", id }), undefined);
  assert.equal(store.profiles()[id].notes[0].original, "Original");
});
