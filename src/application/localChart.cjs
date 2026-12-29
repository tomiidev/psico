const rules = require("../domain/chart.cjs");

// Local repositories are synchronous, including transaction callbacks.
module.exports = function localChart(repo, now = Date.now) {
  function persist(data) {
    const { action, id, kind, note, version, body, reason } = data;
    if (action === "correct") {
      if (
        !Number.isSafeInteger(note) ||
        !Number.isSafeInteger(version) ||
        !rules.validCorrection(data)
      )
        return;
      const current = repo.note(id, note);
      if (!current || current.version !== version || current.body === body)
        return;
      const result = { at: now(), version: version + 1 };
      repo.correct(id, note, result, body, reason.trim());
      return result;
    }
    if (action === "draft") {
      const clean = rules.cleanDraft(data);
      if (!clean) return;
      if (kind === "note" && !Object.values(clean).some(Boolean))
        repo.clear(id, kind);
      else repo.draft(id, kind, clean);
      return { id };
    }
    if (action === "therapy") {
      const clean = rules.cleanTherapy(data.value);
      if (!clean) return;
      repo.therapy(id, clean);
      return { id, therapy: clean };
    }
    const result = repo.apply(data);
    if (result && ["note", "clinical", "personal"].includes(action))
      repo.clear(id, action);
    return result;
  }
  return function update(data) {
    const { action, id, requestId } = data;
    if (action === "archive" || action === "reactivate") {
      if (!repo.known(id)) return;
      return repo.transaction(false, () => {
        const at = now(),
          archived = action === "archive";
        if (archived && repo.hasOpenSessions(id, at)) return;
        repo.archive(id, archived, at);
        return { id, archived: repo.archived(id) };
      });
    }
    if (action !== "create" && repo.archived(id)) return;
    if (requestId === undefined) return persist(data);
    if (
      typeof requestId !== "string" ||
      !/^[a-f0-9-]{36}$/.test(requestId) ||
      !["create", "note", "document", "correct"].includes(action)
    )
      return;
    return repo.transaction(action === "create", (receipts) => {
      const previous = receipts.read(requestId, data);
      if (previous) return previous.matches ? previous.result : undefined;
      const result = persist(data);
      if (result) receipts.save(requestId, data, result);
      return result;
    });
  };
};
