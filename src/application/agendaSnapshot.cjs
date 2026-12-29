const planSessions = require("./planSessions.cjs");
const current = ({ version, rows }) => ({
  version,
  rows: rows.filter((r) => !r.removed).sort((a, b) => a.start - b.start),
});
// Mutates only the transaction-local snapshot. Persist it only on success.
function applyChange(a, data, newId, now = Date.now) {
  const { rows } = a;
  const plan = planSessions(
    {
      version: () => a.version,
      active: () => current(a).rows,
      removed: (key, id) =>
        rows.filter((r) => r.removed === key && r.id === id),
      find: (id, num) =>
        rows.find((r) => r.num === num && r.id === id && !r.removed),
      following: (first) =>
        rows
          .filter(
            (r) =>
              !r.removed && r.series === first.series && r.seq >= first.seq,
          )
          .sort((x, y) => x.seq - y.seq),
    },
    newId,
    now,
  );
  const result = plan(data);
  if (result.error) return { ...current(a), ...result };
  for (const row of result.rows) {
    if (data.action === "attendance") {
      const current = rows.find((r) => r.id === row.id && r.num === row.num);
      if (current) current.attendance = row.attendance;
      continue;
    }
    if (!row.num) rows.push({ ...row, num: a.next++ });
    else
      Object.assign(
        rows.find((r) => r.num === row.num),
        row,
        { removed: result.cancelKey || null },
      );
  }
  a.version++;
  return {
    ...current(a),
    affected: result.rows.length,
    undo: result.cancelKey,
  };
}
module.exports = { current, applyChange };
