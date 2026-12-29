exports.cleanDraft = (data) => {
  const fields = {
    note: ["body", "first", "last", "noteDay"],
    clinical: ["reason", "background", "goals", "next"],
    personal: ["name", "email", "phone", "birth"],
  };
  const { kind, value } = data;
  if (
    typeof kind !== "string" ||
    !Object.hasOwn(fields, kind) ||
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  )
    return;
  const clean = {};
  for (const k of fields[kind]) {
    const v = value[k] ?? "";
    if (typeof v !== "string" || v.length > (k === "body" ? 30000 : 10000))
      return;
    clean[k] = v;
  }

  if (kind === "note" && value.events !== undefined) {
    const { events } = value;
    if (
      !Array.isArray(events) ||
      events.length < 2 ||
      !events.every((v) => typeof v === "string" && v.length <= 300)
    )
      return;
    clean.events = events;
  }
  return clean;
};
exports.validCorrection = ({ body, reason }) =>
  typeof body === "string" &&
  !!body.trim() &&
  body.length <= 30000 &&
  typeof reason === "string" &&
  !!reason.trim() &&
  reason.length <= 500;
exports.canArchive = (rows, id, now) =>
  !rows.some(
    (r) => r.id === id && !r.removed && r.start + r.minutes * 60000 > now,
  );
