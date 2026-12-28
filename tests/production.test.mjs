import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import createStore from "../src/infrastructure/sqlite/store.cjs";

test("producción inicia y reinicia sin pacientes ni citas de ejemplo", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pulso-test-"));
  t.after(() => rmSync(dir, { recursive: true }));
  for (let i = 0; i < 2; i++) {
    const store = createStore("", dir, {}, { seedDemo: false });
    try {
      assert.deepEqual(store.profiles(), {});
      assert.deepEqual(store.agenda.list().rows, []);
    } finally {
      store.close();
    }
  }
});
