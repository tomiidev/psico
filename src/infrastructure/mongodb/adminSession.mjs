import { randomBytes } from "node:crypto";
import access from "../http/access.cjs";
import { hashToken } from "./responses.mjs";
export function adminSession(db, secret) {
  const account = JSON.parse(Buffer.from(secret, "base64url").toString());
  const key = hashToken(secret),
    sessions = db.collection("web_admin_sessions");
  function filter(token) {
    return {
      _id: "admin",
      key,
      digest: hashToken(token),
      expires: { $gt: Date.now() },
    };
  }
  return {
    username: account.username,
    async login({ username, password }) {
      if (
        typeof username !== "string" ||
        typeof password !== "string" ||
        !(await access.verify(
          account,
          new URLSearchParams({ username, password }),
        ))
      )
        return;
      const token = randomBytes(32).toString("base64url");
      await sessions.replaceOne(
        { _id: "admin" },
        {
          _id: "admin",
          key,
          digest: hashToken(token),
          expires: Date.now() + 3600000,
        },
        { upsert: true },
      );
      return token;
    },
    valid: (token) => token && sessions.findOne(filter(token)),
    logout: (token) => sessions.deleteOne(filter(token)),
  };
}
