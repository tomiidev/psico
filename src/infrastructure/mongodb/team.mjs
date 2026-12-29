import { primary, workspace } from "./workspace.mjs";
export async function listTeam(root, session) {
  if (session.role !== "owner") return null;
  const db = workspace(root, session);
  const members = await root
    .collection("web_members")
    .find(
      { tenantId: session.tenantId, active: true },
      { projection: { professionalId: 1, role: 1 } },
    )
    .toArray();
  if (session.tenantId === primary.tenantId)
    members.unshift({
      _id: session.username,
      professionalId: primary.professionalId,
      role: primary.role,
    });
  await db.collection("web_audit").insertOne({
    at: new Date(),
    actor: session.professionalId,
    route: "team",
  });
  return members;
}
