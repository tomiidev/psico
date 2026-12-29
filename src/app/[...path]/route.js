import access from "../../infrastructure/http/access.cjs";
import {
  cloud,
  configured,
  origin,
  connect,
  sessionFor,
  signIn,
  limit,
} from "../../infrastructure/mongodb/cloud.mjs";
import {
  profiles,
  update,
  calendar,
} from "../../infrastructure/mongodb/charts.mjs";
import {
  answer,
  results,
  invite,
  sendOnce,
  plan,
  snapshot,
  review,
  tick,
} from "../../infrastructure/mongodb/delivery.mjs";
import { hashToken } from "../../infrastructure/mongodb/responses.mjs";

export const runtime = "nodejs";
export const maxDuration = 60;
function login(status) {
  const { body, headers } = access.loginPage(status);
  return new Response(body, { status, headers });
}
const json = (data, status = 200) => Response.json(data, { status });
const fail = (status) => json({}, status);
function redirect(location, token = "") {
  const response = new Response(null, {
    status: 303,
    headers: { Location: location },
  });
  response.headers.set(
    "Set-Cookie",
    "pulso_session=" +
      token +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
      (token ? access.lifetime / 1000 : 0) +
      (origin()?.startsWith("https:") ? "; Secure" : ""),
  );
  return response;
}
async function dispatch(req, path) {
  if (!cloud()) return fail(404);
  const post = req.method === "POST";
  if (!post && path === "login") return login(200);
  if (!post && path === "logout")
    return new Response(null, { status: 303, headers: { Location: "/login" } });
  if (!configured())
    return new Response("Falta configurar el servicio de Pulso.", {
      status: 503,
    });
  if (post && req.headers.get("origin") !== origin()) return fail(403);
  if (path === "cron") {
    if (
      post ||
      !process.env.CRON_SECRET ||
      req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
    )
      return fail(401);
    return json(await tick(await connect()));
  }
  const db = await connect();
  const token = req.cookies.get("pulso_session")?.value;
  if (post && path === "logout") {
    if (token)
      await db
        .collection("web_auth")
        .updateOne(
          { _id: "professional", digest: hashToken(token) },
          { $unset: { digest: 1, expires: 1 } },
        );
    return redirect("/login");
  }
  const type = req.headers.get("content-type")?.split(";")[0];
  if (post && path === "login") {
    if (
      type !== "application/x-www-form-urlencoded" ||
      Number(req.headers.get("content-length")) > 2048
    )
      return fail(400);
    const result = await signIn(db, await req.formData());
    return result.token ? redirect("/", result.token) : login(result.status);
  }
  if (post && type !== "application/json") return fail(415);
  if (post && ["check", "submit"].includes(path)) {
    if (!(await limit(db, "survey:" + req.headers.get("x-real-ip"), 90)))
      return fail(429);
    const raw = await req.text();
    if (raw.length > 1024) return fail(413);
    const data = JSON.parse(raw);
    const code = await answer(db, data.token, data.answers, path === "submit");
    if (path === "check" && [200, 409].includes(code))
      return json({ used: code === 409 });
    return code === 201 ? json({ ok: true }, 201) : fail(code);
  }
  const session = await sessionFor(db, token);
  if (!session) return fail(401);
  const data = post ? await req.json() : null;
  if (post && (!data || typeof data !== "object" || Array.isArray(data)))
    return fail(400);
  const id = data?.id;
  if (
    post &&
    !(path === "profile" && data.action === "create") &&
    (typeof id !== "string" || !/^PAC-[A-Z0-9]+$/.test(id))
  )
    return fail(422);
  const file = !post && /^file\/(PAC-[A-Z0-9]+)\/(\d+)$/.exec(path);
  let out;
  if (file) {
    const doc = await db
      .collection("web_files")
      .findOne({ _id: file[1] + ":" + file[2] });
    if (!doc) return fail(404);
    out = new Response(doc.content.buffer, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition":
          'attachment; filename="documento-' + file[2] + '.pdf"',
      },
    });
  } else {
    const actions = post
      ? {
          profile: () => update(db, data),
          calendar: () => calendar(db, data),
          invite: () => invite(db, id),
          once: () => sendOnce(db, data),
          plan: () => plan(db, data),
          review: () => review(db, data),
          contact: async () => {
            const c = await db.collection("web_charts").findOne({ _id: id });
            return c && { email: c.email };
          },
        }
      : {
          profiles: () => profiles(db),
          calendar: () => calendar(db),
          results: () => results(db),
          tracking: () => snapshot(db),
        };
    if (!Object.hasOwn(actions, path)) return fail(404);
    const result = await actions[path]();
    if (!result) return fail(422);
    out = json(result);
  }
  if (post || file || path === "profiles")
    await db.collection("web_audit").insertOne({
      at: new Date(),
      actor: "professional",
      route: file ? "file" : path,
      id: file ? file[1] : data?.action === "create" ? undefined : id,
      action: [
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
      ].includes(data?.action)
        ? data.action
        : null,
    });
  out.headers.set("X-Session-Expires", String(session.expires));
  return out;
}
async function handle(req, { params }) {
  let res;
  try {
    res = await dispatch(req, (await params).path.join("/"));
  } catch (error) {
    res = fail(error instanceof SyntaxError ? 400 : 503);
  }
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "same-origin");
  return res;
}
export { handle as GET, handle as POST };
