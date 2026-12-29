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

for (const kind of ["note", "personal", "clinical"])
  test("archivo espera el borrador de " + kind, async () => {
    let offline = true;
    const calls = [];
    const api = consultation(
      async (_, data) => {
        calls.push(data);
        if (offline && data.action === "draft") throw Error("sin red");
        return { archived: true };
      },
      [],
      {},
      false,
    );
    api.draft("PAC-A", kind, { body: "uno" }, () => {});
    api.draft("PAC-A", kind, { body: "dos" }, () => {});
    for (let i = 0; i < 2; i++)
      await assert.rejects(api.profile("archive", "PAC-A", {}), {
        code: "DRAFT_PENDING",
      });
    offline = false;
    await api.profile("archive", "PAC-A", {});
    assert.deepEqual(
      calls.map((c) => c.action),
      ["draft", "draft", "draft", "archive"],
    );
    assert.ok(calls.slice(0, 3).every((c) => c.value.body === "dos"));
  });

test("un autoguardado fallido antes de archivar conserva el texto para reintentar", async () => {
  const calls = [];
  const failed = Promise.withResolvers();
  const api = consultation(
    async (_, data) => {
      calls.push(data);
      if (calls.length === 1) throw Error("desconectado");
      return { archived: true };
    },
    [],
    {},
    false,
  );
  api.draft("PAC-A", "note", { body: "texto" }, (state) => {
    if (state === "failed") failed.resolve();
  });
  await failed.promise;
  await api.profile("archive", "PAC-A", {});
  assert.deepEqual(
    calls.map((c) => c.action),
    ["draft", "draft", "archive"],
  );
  assert.deepEqual(calls[0], calls[1]);
});
