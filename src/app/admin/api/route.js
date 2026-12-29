import { randomBytes } from "node:crypto";
import access from "../../../infrastructure/http/access.cjs";
import {
  cloud,
  configured,
  connect,
  limit,
  origin,
} from "../../../infrastructure/mongodb/cloud.mjs";
import { hashToken } from "../../../infrastructure/mongodb/responses.mjs";
import { directory, manage } from "../../../infrastructure/mongodb/admin.mjs";

const cookie = "pulso_admin";
const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
function sessionCookie(token) {
  const res = reply({ ok: true });
  res.headers.set(
    "Set-Cookie",
    cookie +
      "=" +
      token +
      "; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=" +
      (token ? 3600 : 0) +
      (origin()?.startsWith("https:") ? "; Secure" : ""),
  );
  return res;
}
async function handle(req) {
  try {
    if (!cloud()) return reply({}, 404);
    const secret = process.env.PULSO_ADMIN_ACCOUNT;
    if (!configured() || !secret || secret === process.env.PULSO_ACCOUNT)
      return reply({ error: "Administración sin configurar." }, 503);
    const post = req.method === "POST";
    if (
      post &&
      (req.headers.get("origin") !== origin() ||
        req.headers.get("content-type") !== "application/json")
    )
      return reply({}, 403);
    const raw = post ? await req.text() : "{}";
    if (raw.length > 4096) return reply({}, 413);
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data))
      return reply({}, 400);
    const db = await connect(),
      sessions = db.collection("web_admin_sessions");
    const account = JSON.parse(Buffer.from(secret, "base64url").toString());
    const key = hashToken(secret);
    if (post && data.action === "login") {
      if (!(await limit(db, "admin-login", 5)))
        return reply(
          { error: "Esperá un minuto antes de volver a intentar." },
          429,
        );
      if (
        typeof data.username !== "string" ||
        typeof data.password !== "string" ||
        !(await access.verify(
          account,
          new URLSearchParams({
            username: data.username,
            password: data.password,
          }),
        ))
      )
        return reply({ error: "Usuario o contraseña incorrectos." }, 401);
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
      return sessionCookie(token);
    }
    const token = req.cookies.get(cookie)?.value;
    const filter = {
      _id: "admin",
      key,
      digest: hashToken(token || ""),
      expires: { $gt: Date.now() },
    };
    if (!token || !(await sessions.findOne(filter))) return reply({}, 401);
    if (!post) return reply(await directory(db));
    if (data.action === "logout") {
      await sessions.deleteOne(filter);
      return sessionCookie("");
    }
    const result = await manage(db, data, account.username);
    return reply(result, result.error ? 422 : 200);
  } catch (e) {
    if (e.code === 11000)
      return reply({ error: "Ese usuario ya existe." }, 409);
    return reply(
      { error: "No se pudo completar la operación." },
      e instanceof SyntaxError ? 400 : 503,
    );
  }
}
export { handle as GET, handle as POST };
