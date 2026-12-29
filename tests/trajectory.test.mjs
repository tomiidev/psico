import test from "node:test";
import assert from "node:assert/strict";
import { trajectory } from "../src/domain/clinical.mjs";
import { DAY, midnight } from "../src/domain/calendar.mjs";

const now = midnight("2026-12-29") + 3600000;

test("El período incluye hoy y comienza a medianoche de Uruguay", () => {
  for (const weeks of [4, 8, 12]) {
    const start = midnight("2026-12-29") - (weeks * 7 - 1) * DAY;
    const records = [now, start - 1, start, now + 1].map((at, total) => ({
      at,
      total,
    }));
    const { data } = trajectory({ fresh: true, records }, weeks, [], now);
    assert.deepEqual(
      data.map((d) => d.q),
      [2, 0],
    );
  }
});

test("Una respuesta fuera del período no se reemplaza con datos simulados", () => {
  const dates = Array(12).fill("Demo");
  const p = { q: Array(12).fill(3), is: Array(12).fill(50) };
  assert.equal(trajectory(p, 4, dates, now).data.length, 4);
  p.records = [{ at: now - 35 * DAY, total: 7 }];
  assert.deepEqual(trajectory(p, 4, dates, now).data, []);
  const series = trajectory(p, 8, dates, now);
  assert.equal(series.simulated, false);
  assert.deepEqual(
    series.data.map((d) => d.q),
    [7],
  );
  assert.deepEqual(trajectory({ fresh: true }, 8, [], now).data, []);
});
