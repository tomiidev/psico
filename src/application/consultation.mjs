import { stamp } from "../domain/calendar.mjs";
import { patientName } from "../domain/patient.mjs";
export function consultation(
  request,
  fixtures,
  names,
  demo = true,
  cloud = false,
) {
  const pending = new Map();
  const drafts = new Map();
  function flush(slot) {
    const task = drafts.get(slot);
    if (!task) return;
    clearTimeout(task.timer);
    if (!task.promise)
      task.promise = (async () => {
        await task.previous;
        try {
          await request("profile", task.data);
          if (drafts.get(slot) === task) task.show("Borrador guardado");
        } catch {
          if (drafts.get(slot) === task)
            task.show("Sin guardar. Revisá la conexión y volvé a editar.");
        } finally {
          if (drafts.get(slot) === task) drafts.delete(slot);
        }
      })();
    return task.promise;
  }
  function draft(id, kind, value, show) {
    if (demo) return;
    const slot = id + ":" + kind;
    const prior = drafts.get(slot);
    clearTimeout(prior?.timer);
    const task = {
      data: { action: "draft", id, kind, value },
      show,
      previous: prior?.promise ?? prior?.previous,
    };
    drafts.set(slot, task);
    show("Guardando borrador…");
    task.timer = setTimeout(() => flush(slot), 400);
  }
  async function profile(action, id, fields) {
    if (action === "archive")
      await Promise.all(
        ["note", "clinical", "personal"].map((kind) => flush(id + ":" + kind)),
      );
    else await flush(id + ":" + action);
    const payload = { action, id, ...fields };
    if (!["create", "note", "document", "correct"].includes(action))
      return request("profile", payload);
    const slot = action + ":" + (id ?? "");
    const input = JSON.stringify(payload);
    let attempt = pending.get(slot);
    if (attempt?.input !== input) {
      attempt = { input, requestId: crypto.randomUUID() };
      pending.set(slot, attempt);
    }
    const result = await request("profile", {
      ...payload,
      requestId: attempt.requestId,
    });
    if (pending.get(slot) === attempt) pending.delete(slot);
    return result;
  }
  async function load() {
    const [profiles, calendar, results] = await Promise.all([
      request("profiles"),
      request("calendar"),
      demo || cloud ? request("results") : {},
    ]);
    const cases = fixtures.map((c) => ({
      ...c,
      name: patientName(names[c.id]) || patientName(c.name),
    }));
    for (const [id, fields] of Object.entries(profiles)) {
      let c = cases.find((c) => c.id === id);
      if (!c) {
        c = newPatient(id, fields);
        cases.push(c);
      }
      const name = patientName(fields.name) || patientName(c.name);
      Object.assign(c, fields, { id, name });
      c.notes = c.notes.map((note) => ({ ...note, date: stamp(note.at) }));
    }
    return { cases: mergeResults(cases, results), calendar };
  }
  return {
    load,
    draft,

    review: (id, keys) => request("review", { id, keys }),
    results: () => request("results"),
    agenda: (body) => request("calendar", body),
    tracking: () => request("tracking"),
    invite: (id) => request("invite", { id }),
    contact: (id) => request("contact", { id }),
    plan: (body) => request("plan", body),
    sendOnce: (body) => request("once", body),
    profile,
  };
}
export function newPatient(id, fields) {
  return {
    id,
    fresh: true,
    q: [],
    is: [],
    draft: "",
    notes: [],
    seen: false,
    plan: "Completar el motivo de consulta y acordar los primeros objetivos.",
    ...fields,
    name: patientName(fields?.name),
  };
}
export function mergeResults(cases, results) {
  return cases.map((c) => {
    const records = results[c.id] || [];
    if (records[0]?.key) {
      const seen = records.every((r) => r.reviewed);
      return records.at(-1).key === c.records?.at(-1)?.key && seen === c.seen
        ? c
        : { ...c, records, seen };
    }
    return records.at(-1)?.at === c.records?.at(-1)?.at
      ? c
      : { ...c, records, seen: false };
  });
}
export function prepareNote(body, first, last, sessionDay) {
  const a = first.trim(),
    b = last.trim();
  if (!body.trim() || !!a !== !!b)
    throw Error(
      "Completá la nota y ambos eventos o dejá ambos eventos vacíos.",
    );
  return { body, path: a ? [a, b] : null, sessionDay };
}
