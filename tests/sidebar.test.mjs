import test from "node:test";
import assert from "node:assert/strict";
import { sidebarPage } from "../src/application/sidebar.mjs";

test("el directorio cuenta todas las coincidencias y pagina cada filtro", () => {
  const patients = rows.map((row, i) => ({ ...row, hasBuffer: i > 10 }));
  const page = (group, query = "") =>
    sidebarPage(patients, { group, query, page: 2 }, new Set(["PAC-1"]));
  assert.deepEqual(page(0).counts, [22, 1, 12, 1]);
  assert.deepEqual(page(1).ids, ["PAC-1"]);
  assert.deepEqual(page(2).ids, ["PAC-21", "PAC-22"]);
  assert.deepEqual(page(3).ids, ["PAC-0"]);
  assert.deepEqual(page(0, "lucia").counts, [12, 0, 12, 0]);
});

const rows = Array.from({ length: 23 }, (_, i) => ({
  id: "PAC-" + i,
  archived: i === 0,
  name: i > 10 ? "Lucía" : "Juan",
}));

test("el sidebar pagina de a diez y ajusta páginas fuera de rango", () => {
  const page = (page) => sidebarPage(rows, { page, query: "" });
  assert.equal(page(0).page, 1);
  assert.equal(page(1).ids.length, 10);
  assert.equal(page(2).ids[0], "PAC-11");
  assert.deepEqual(page(5), { page: 3, pages: 3, ids: ["PAC-21", "PAC-22"] });
});

test("busca y filtra pendientes antes de paginar", () => {
  assert.deepEqual(sidebarPage(rows, { page: 2, query: "lucia" }).ids, [
    "PAC-21",
    "PAC-22",
  ]);
  assert.deepEqual(
    sidebarPage(
      rows,
      { query: "pac-", review: true },
      new Set(["PAC-0", "PAC-22"]),
    ).ids,
    ["PAC-22"],
  );
  assert.deepEqual(sidebarPage(rows, { query: "zzz" }).ids, []);
});
