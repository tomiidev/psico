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
exports.cleanTherapy = (data) => {
  const { objectives, sessions } = data || {};
  if (
    !Array.isArray(objectives) ||
    objectives.length > 30 ||
    !objectives.every(
      (item) =>
        item &&
        typeof item.id === "string" &&
        /^[a-f0-9-]{36}$/.test(item.id) &&
        typeof item.text === "string" &&
        !!item.text.trim() &&
        item.text.length <= 500 &&
        ["active", "paused", "done"].includes(item.status),
    ) ||
    !Array.isArray(sessions) ||
    sessions.length > 500 ||
    !sessions.every(
      (item) =>
        item &&
        Number.isSafeInteger(item.at) &&
        typeof item.sessionDay === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.sessionDay) &&
        typeof item.carry === "string" &&
        item.carry.length <= 3000 &&
        typeof item.agreements === "string" &&
        item.agreements.length <= 3000 &&
          (item.appointmentNum === undefined ||
            item.appointmentNum === null ||
            Number.isSafeInteger(item.appointmentNum)) &&
          (item.attendance === undefined ||
            ["attended", "no_show", "unrecorded", null].includes(
              item.attendance,
            )) &&
        (item.perspective === undefined ||
          (typeof item.perspective === "string" &&
            item.perspective.length <= 3000)),
    )
  )
    return;
  return { objectives, sessions };
};
exports.canArchive = (rows, id, now) =>
  !rows.some(
    (r) => r.id === id && !r.removed && r.start + r.minutes * 60000 > now,
  );
