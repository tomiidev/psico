import { matchesPatient } from "../domain/patient.mjs";

const size = 10;

export function sidebarPage(rows, { page, query, review, group }, pendingIds) {
  const found = rows.filter((row) => matchesPatient(row, query));
  const active = found.filter((row) => !row.archived);
  const groups = [
    active,
    active.filter((row) => pendingIds?.has(row.id)),
    active.filter((row) => row.hasNoteDraft || row.hasBuffer),
    found.filter((row) => row.archived),
  ];
  const directory =
    Number.isInteger(group) && group >= 0 && group < groups.length;
  const matches = groups[directory ? group : review ? 1 : 0];
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const current = Math.min(
    pages,
    Math.max(1, Number.isSafeInteger(page) ? page : 1),
  );
  const start = (current - 1) * size;
  return {
    ...(directory && { counts: groups.map((rows) => rows.length) }),
    page: current,
    pages,
    ids: matches.slice(start, start + size).map(({ id }) => id),
  };
}
