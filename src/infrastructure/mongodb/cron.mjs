import { runCron } from "../../application/delivery.mjs";
import { primary, workspace } from "./workspace.mjs";
import { tick } from "./delivery.mjs";
export function cron(root) {
  return runCron({
    primary,
    suspended: () =>
      root.collection("web_tenants").distinct("_id", { status: "suspended" }),
    members: () =>
      root
        .collection("web_members")
        .find(
          { active: true },
          { projection: { tenantId: 1, professionalId: 1 } },
        ),
    tick: (member) => tick(workspace(root, member)),
  });
}
