import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { mergeResults, prepareNote } from "../src/application/consultation.mjs";
import { comparePatterns, samplePeriods } from "../src/domain/relations.mjs";
test("las capas internas son independientes de las interfaces y de la persistencia", () => {
  for (const root of ["src", "scripts"]) {
    for (const path of readdirSync(root, { recursive: true }).filter((p) =>
      /\.(jsx?|cjs|mjs|css)$/.test(p),
    )) {
      const source = readFileSync(root + "/" + path, "utf8");
      assert.doesNotMatch(
        source,
        /\blegacy\b|innerHTML|dangerouslySetInnerHTML/,
        path,
      );
      if (/^(application|domain)/.test(path))
        assert.doesNotMatch(
          source,
          /infrastructure|presentation|node:sqlite|\breact\b|\bfetch\(/,
          path,
        );
      if (path.startsWith("presentation"))
        assert.doesNotMatch(source, /infrastructure|node:sqlite/, path);
    }
  }
});
test("solo nuevas mediciones reabren la revisión y conservan el borrador", () => {
  const p = { id: "a", seen: true, records: [{ at: 1 }], draft: "texto" };
  assert.equal(mergeResults([p], { a: [{ at: 1 }] })[0], p);
  const [next] = mergeResults([p], { a: [{ at: 2 }] });
  assert.equal(next.seen, false);
  assert.equal(next.draft, p.draft);
});
test("una nota mantiene el texto literal y exige eventos en pares", () => {
  assert.throws(() => prepareNote("texto", ["a", ""], ""));
  assert.deepEqual(prepareNote("  texto", [" a ", "b"], ""), {
    body: "  texto",
    path: ["a", "b"],
    sessionDay: "",
  });
});
test("la comparación agrupa relaciones por fecha y período", () => {
  const { groups, counts } = comparePatterns(
    samplePeriods(),
    "2026-12-01",
    false,
  );
  assert.deepEqual(counts, [4, 4]);
  assert.deepEqual(
    groups.map((group) => group.length),
    [1, 1, 1],
  );
});

import { buildSync } from "esbuild";

function checkGraph(inputs) {
  const visited = new Set(),
    visiting = new Set();
  function visit(file) {
    if (visited.has(file)) return;
    assert.ok(!visiting.has(file), "Ciclo en " + file);
    visiting.add(file);
    const layer = file.split("/")[1];
    for (const { path, external } of inputs[file].imports) {
      if (["domain", "application"].includes(layer)) {
        const target = path.split("/")[1];
        assert.ok(
          !external &&
            (target === "domain" ||
              (layer === "application" && target === layer)),
          file + " -> " + path,
        );
      }
      if (!external) visit(path);
    }
    visiting.delete(file);
    visited.add(file);
  }
  Object.keys(inputs).forEach(visit);
}

test("el núcleo depende hacia adentro y el grafo no tiene ciclos", () => {
  const entryPoints = readdirSync("src", { recursive: true })
    .filter((p) => /\.[cm]?jsx?$/.test(p))
    .map((p) => "src/" + p);
  const { metafile } = buildSync({
    entryPoints,
    bundle: true,
    write: false,
    platform: "node",
    packages: "external",
    metafile: true,
    outdir: "out",
    treeShaking: false,
  });
  checkGraph(metafile.inputs);
  const edge = (path) => ({ imports: [{ path }] });
  assert.throws(
    () => checkGraph({ "src/domain/a": edge("src/application/b") }),
    /domain.*application/,
  );
  assert.throws(
    () =>
      checkGraph({
        "src/domain/a": edge("src/domain/b"),
        "src/domain/b": edge("src/domain/a"),
      }),
    /Ciclo/,
  );
});

test("las rutas HTTP no consultan colecciones directamente", () => {
  for (const path of [
    "src/app/[...path]/route.js",
    "src/app/admin/api/route.js",
  ])
    assert.doesNotMatch(readFileSync(path, "utf8"), /\.collection\s*\(/);
});
