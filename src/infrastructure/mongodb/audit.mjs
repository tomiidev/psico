import { atomic } from "./cloud.mjs";
import { requireWorkspace } from "./workspace.mjs";

const actions = new Set([
  "create",
  "note",
  "correct",
  "document",
  "draft",
  "archive",
  "reactivate",
  "personal",
  "clinical",
  "cancel",
  "move",
  "restore",
]);
export function audit(db, route, id, action, opts) {
  requireWorkspace(db);
  return db.collection("web_audit").insertOne(
    {
      at: new Date(),
      actor: db.professionalId,
      route,
      id,
      action: actions.has(action) ? action : null,
    },
    opts,
  );
}

export function clinicalWrite(db, route, { id, action }, work) {
  requireWorkspace(db);
  return atomic(db, async (opts) => {
    const result = await work(opts);
    if (result)
      await audit(
        db,
        route,
        route === "profile" && action === "create" ? result.id : id,
        action,
        opts,
      );
    return result;
  });
}
