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
  assert.throws(() => prepareNote("texto", "a", "", ""));
  assert.deepEqual(prepareNote("  texto", " a ", "b", ""), {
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
