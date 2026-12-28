import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import vault from "../src/infrastructure/vault.cjs";
import ops from "../src/infrastructure/operations.cjs";
import createStore from "../src/infrastructure/sqlite/store.cjs";

test("la cuenta requiere la clave externa y detecta cambios", () => {
  const key = randomBytes(32);
  const account = { secret: "SECRETO-DE-PRUEBA" };
  const value = vault.seal(account, key);
  assert.ok(!value.includes(account.secret));
  assert.deepEqual(vault.unseal(value, key), account);
  assert.throws(() => vault.unseal(value, randomBytes(32)));
  const changed = JSON.parse(value);
  changed.sealed = "ZZZZ" + changed.sealed.slice(4);
  assert.throws(() => vault.unseal(JSON.stringify(changed), key));
});

test("recupera ficha, PDF, notas, citas y auditoría desde una copia cifrada", (t) => {
  const dir = fs.mkdtempSync(join(tmpdir(), "pulso-vault-"));
  const key = randomBytes(32);
  const close = [];
  t.after(() => {
    for (const item of close) item.close();
    fs.rmSync(dir, { recursive: true });
  });
  const store = createStore("", dir, {}, { key });
  close.push(store);
  const log = ops.audit(dir, key);
  close.push(log);
  const name = "FICHA CONFIDENCIAL DE PRUEBA";
  const { id } = store.update({
    action: "create",
    name,
    email: "",
    birth: "",
    phone: "",
  });
  const body = "TEXTO CLINICO DE PRUEBA";
  store.update({ action: "note", body, id, path: null });
  const pdf = Buffer.from("%PDF-1.5 contenido ficticio");
  const { num } = store.update({
    action: "document",
    title: "archivo",
    id,
    base64: pdf.toString("base64"),
  });
  const start = Math.ceil(Date.now() / 86400000) * 86400000 + 15 * 3600000;
  store.agenda.change({
    action: "create",
    id,
    start,
    minutes: 50,
    count: 1,
    period: 0,
    revision: store.agenda.list().version,
  });
  const res = new EventEmitter();
  res.statusCode = 200;
  log.observe(
    { method: "POST", url: "/profile", auditId: id, auditAction: "note", body },
    res,
    true,
  );
  res.emit("finish");
  const snapshot = ops.backup(dir, join(dir, "copies"), key);
  for (const file of ["directorio", "seguimientos", "auditoria"]) {
    const raw = fs.readFileSync(join(snapshot, file + ".sqlite"));
    for (const value of ["SQLite format 3", name, body, id, pdf])
      assert.ok(!raw.includes(value));
  }
  const dest = join(dir, "restore");
  ops.restore(snapshot, dest, key);
  const restored = createStore("", dest, {}, { key });
  close.push(restored);
  assert.equal(restored.profiles()[id].name, name);
  assert.equal(restored.profiles()[id].notes[0].body, body);
  assert.deepEqual(restored.file(id, num), pdf);
  assert.equal(restored.agenda.list().rows[0].id, id);
  const db = vault.database(dest, "auditoria", key, true);
  close.push(db);
  const events = db.prepare("SELECT * FROM events").all();
  assert.equal(events[1].record, id);
  assert.equal(events[1].operation, "POST profile.note");
  assert.ok(!JSON.stringify(events).includes(body));
  assert.throws(() => ops.restore(snapshot, dest, key));
  fs.appendFileSync(join(snapshot, "directorio.sqlite"), "alteración");
  assert.throws(
    () => ops.restore(snapshot, join(dir, "bad"), key),
    /verificar/,
  );
});
