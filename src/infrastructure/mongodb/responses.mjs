import { createHash } from "node:crypto";
import followup from "../../domain/followup.cjs";
export const hashToken = (token) =>
  createHash("sha256").update(token).digest("hex");

// One conditional update consumes the invitation and stores its response.
export async function receiveResponse(db, token, answers) {
  if (typeof token !== "string" || !token || !followup.validAnswers(answers))
    return 422;
  const invitations = db.collection("invitations"),
    tokenHash = hashToken(token);
  const at = new Date();
  const result = await invitations.updateOne(
    {
      tokenHash,
      createdAt: { $lte: at },
      expiresAt: { $gt: at },
      state: { $in: ["Pendiente", "Enviando", "Verificar envío"] },
      response: { $exists: false },
    },
    {
      $set: {
        state: "Respondido",
        response: {
          at,
          answers,
          total: answers.reduce((sum, v) => sum + v, 0),
        },
      },
      $unset: { remindAt: "", sealedToken: "" },
    },
  );
  if (result.modifiedCount) return 201;
  const used = await invitations.findOne(
    { tokenHash, state: "Respondido", expiresAt: { $gt: at } },
    { projection: { _id: 1 } },
  );
  return used ? 409 : 410;
}
