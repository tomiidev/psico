import test from "node:test";
import assert from "node:assert/strict";
import { consultation } from "../src/application/consultation.mjs";
import createStore from "../src/infrastructure/sqlite/store.cjs";

test("reintentar una operación confirmada conserva una ficha, una nota y un PDF", async (t) => {
  const store = createStore("", "", {});
  t.after(() => store.close());
  let lost = true;
  const api = consultation(
    async (path, body) => {
      const result = store.update(body);
      assert.ok(result);
      assert.equal(store.update({ ...body, id: "PAC-OTRO" }), undefined);
      if (lost) {
        lost = false;
        throw Error("respuesta perdida");
      }
      return result;
    },
    [],
    {},
    false,
  );
  async function retry(...args) {
    lost = true;
    await assert.rejects(api.profile(...args), /respuesta perdida/);
    return api.profile(...args);
  }
  const { id } = await retry("create", undefined, {
    name: "Prueba",
    phone: "",
    email: "",
    birth: "",
  });
  const note = { body: "Nota", path: null };
  await retry("note", id, note);
  await retry("document", id, {
    title: "archivo",
    base64: Buffer.from("%PDF-1.4").toString("base64"),
  });
  const profiles = store.profiles();
  assert.deepEqual(Object.keys(profiles), [id]);
  assert.equal(profiles[id].notes.length, 1);
  assert.equal(profiles[id].docs.length, 1);
  await api.profile("note", id, note);
  assert.equal(store.profiles()[id].notes.length, 2);
});
