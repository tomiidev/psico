import chartRules from "../domain/chart.cjs";
import applyProfile from "./updateProfile.cjs";

// All repository operations belong to the caller's transaction.
export async function changeChart(
  data,
  repo,
  { newId, decode, maxFileBytes, now = Date.now },
) {
  const { action, requestId } = data;
  if (requestId !== undefined) {
    if (typeof requestId !== "string" || !/^[a-f0-9-]{36}$/.test(requestId))
      return;
    const previous = await repo.receipt(requestId);
    if (previous) return previous.matches ? previous.result : undefined;
  }
  const create = action === "create";
  const c = create
    ? { notes: [], docs: [], buffers: {} }
    : await repo.find(data.id);
  if (!c || (c.archived && action !== "reactivate")) return;
  let file, result;
  if (action === "archive" || action === "reactivate") {
    const a = await repo.agenda();
    if (action === "archive") {
      if (!chartRules.canArchive(a.rows, c.id, now())) return;
      if (c.plan) c.plan.active = 0;
      await repo.cancel(c.id, true);
    }
    await repo.bumpAgenda();
    c.archived = action === "archive";
    result = { id: c.id, archived: c.archived };
  } else if (action === "draft") {
    const { kind } = data;
    const clean = chartRules.cleanDraft(data);
    if (!clean) return;
    if (kind === "note") {
      c.draft = clean.body;
      c.noteFields = clean;
    } else c.buffers[kind] = clean;
    result = { id: c.id };
  } else if (action === "correct") {
    const { body, reason, note, version } = data;
    const n = c.notes.find((x) => x.num === note);
    const corrections = n?.corrections ?? [];
    if (
      !n ||
      corrections.length !== version ||
      !chartRules.validCorrection(data) ||
      body === n.body
    )
      return;
    result = { at: now(), version: version + 1 };
    n.corrections = [...corrections, { ...result, body, reason: reason.trim() }];
    n.body = body;
  } else if (action === "therapy") {
    const clean = chartRules.cleanTherapy(data.value);
    if (!clean) return;
    c.therapy = clean;
    result = { id: c.id, therapy: clean };
  } else {
    const apply = applyProfile(
      {
        saveIdentity({ id, name, phone, birth, email }) {
          const paused = Boolean(c.plan && c.email !== email);
          if (paused) c.plan.active = 0;
          Object.assign(c, { id, name, phone, birth, email });
          return { id, paused };
        },
        saveHistory({ reason, background, goals, next }) {
          c.clinical = { reason, background, goals, next };
        },
        saveNote({ body, path, day, at }) {
          const num = c.notes.length + 1;
          c.notes.unshift({
            num,
            body,
            original: body,
            corrections: [],
            path,
            sessionDay: day || null,
            at,
          });
          delete c.noteFields;
          delete c.draft;
          return num;
        },
        savePDF({ id, title, content, at }) {
          const num = c.docs.length + 1;
          file = { id, num, content };
          c.docs.unshift({ num, title, at });
          return num;
        },
      },
      newId,
      decode,
      now,
    );
    result = apply(data);
    if (!result) return;
    if (file) {
      if (file.content.length > maxFileBytes) return;
      await repo.attach(file);
    }
    if (result.paused) await repo.cancel(c.id, false);
    if (["clinical", "personal"].includes(action)) delete c.buffers[action];
  }

  await repo.save(c, create);
  if (requestId) await repo.remember(requestId, result);
  return result;
}
