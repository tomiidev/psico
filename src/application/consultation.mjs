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
  const reads = new Map();
  function read(path, data) {
    const key = JSON.stringify([path, data ?? null]);
    const current = reads.get(key);
    if (current) return current;
    const task = request(path, data).finally(() => {
      if (reads.get(key) === task) reads.delete(key);
    });
    reads.set(key, task);
    return task;
  }
  function flush(slot) {
    const task = drafts.get(slot);
    if (!task) return;
    clearTimeout(task.timer);
    if (!task.promise)
      task.promise = (async () => {
        await task.previous;
        try {
          await request("profile", task.data);
          if (drafts.get(slot) === task) task.show("saved");
          if (drafts.get(slot) === task) drafts.delete(slot);
        } catch {
          task.promise = null;
          if (drafts.get(slot) === task) task.show("failed");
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
    show("pending");
    task.timer = setTimeout(() => flush(slot), 400);
  }
  async function profile(action, id, fields) {
    const key = id + ":" + action;
    const current = drafts.get(key);
    if (action === "archive") {
      const slots = ["note", "clinical", "personal"].map(
        (kind) => id + ":" + kind,
      );
      await Promise.all(slots.map(flush));
      if (slots.some((slot) => drafts.has(slot)))
        throw Object.assign(new Error("Borrador pendiente"), {
          code: "DRAFT_PENDING",
        });
    } else await flush(key);
    const saved = (result) => {
      if (current && drafts.get(key) === current) drafts.delete(key);
      return result;
    };
    const payload = { action, id, ...fields };
    if (!["create", "note", "document", "correct"].includes(action))
      return saved(await request("profile", payload));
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
    return saved(result);
  }
  async function load() {
    const [profiles, calendar, results] = await Promise.all([
      read("profiles"),
      read("calendar"),
      demo || cloud ? read("results") : {},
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
    async detail(id) {
      const [fields, results] = await Promise.all([
        read("profiles", { id }),
        demo || cloud ? read("results", { id }) : {},
      ]);
      const { seen, ...profile } = fields;
      return {
        ...profile,
        id,
        loaded: true,
        hasBuffer: false,
        hasNoteDraft: false,
        notes: (fields.notes ?? []).map((note) => ({
          ...note,
          date: stamp(note.at),
        })),
        records: results[id] ?? [],
      };
    },
    duplicates: (duplicates, id) => request("profiles", { duplicates, id }),
    history: async (id) => (await read("results", { id }))[id] ?? [],
    patientPage: (params) => read("profiles", params),
    draft,

    review: (id, keys) => request("review", { id, keys }),
    results: () => read("results"),
    agenda: (body) => read("calendar", body),
    tracking: () => request("tracking"),
    saveProgram: (program) => request("programs", { action: "save", program }),
    assignProgram: (id, programId, email, contactConsent) =>
      request("programs", {
        action: "assign",
        id,
        programId,
        email,
        contactConsent,
      }),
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
  let changed = false;
  const merged = cases.map((c) => {
    const summary = results[c.id];
    if (summary?.recent) {
      const last = summary.recent.at(-1);
      const previous = c.recent?.at(-1);
      const seen = last.key
        ? summary.reviewed
        : last.at === previous?.at && c.seen;
      if (
        sameRecords(c.recent, summary.recent) &&
        sameRecords(c.check, summary.check) &&
        c.seen === seen
      )
        return c;
      changed = true;
      return { ...c, recent: summary.recent, check: summary.check, seen };
    }
    const records = summary || [];
    if (records[0]?.key) {
      const seen = records.every((r) => r.reviewed);
      if (sameRecords(c.records, records) && seen === c.seen) return c;
      changed = true;
      return { ...c, records, seen };
    }
    if (sameRecords(c.records, records)) return c;
    changed = true;
    return { ...c, records, seen: false };
  });
  return changed ? merged : cases;
}

function sameRecords(previous = [], next = []) {
  if (Object.is(previous, next)) return true;
  if (!Array.isArray(previous) || !Array.isArray(next)) return false;
  return (
    previous.length === next.length &&
    previous.every((record, index) => {
      const other = next[index];
      if (Object.is(record, other)) return true;
      if (!record || !other || typeof record !== "object") return false;
      const keys = Object.keys(record);
      return (
        keys.length === Object.keys(other).length &&
        keys.every((key) => Object.is(record[key], other[key]))
      );
    })
  );
}
export function prepareNote(body, events, sessionDay) {
  const path = events.map((event) => event.trim());
  if (!body.trim()) throw Error("Completá la nota.");
  if (!path.some(Boolean)) return { body, path: null, sessionDay };
  if (path.length < 2 || path.some((event) => !event || event.length > 300))
    throw Error("Completá al menos dos eventos y quitá los campos vacíos.");
  return { body, path, sessionDay };
}
