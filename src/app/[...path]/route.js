import {summarizeResults} from "../../application/resultSummary.mjs";
import { audit } from "../../infrastructure/mongodb/audit.mjs";
import { listTeam } from "../../infrastructure/mongodb/team.mjs";
import { workspace } from "../../infrastructure/mongodb/workspace.mjs";
import access from "../../infrastructure/http/access.cjs";
import {
  cloud,
  configured,
  origin,
  connect,
  sessionFor,
  signIn,
  signOut,
  limit,
} from "../../infrastructure/mongodb/cloud.mjs";
import {
  directory,
  readProfile,
  contact,
  attachment,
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
} from "../../infrastructure/mongodb/delivery.mjs";
import { cron } from "../../infrastructure/mongodb/cron.mjs";
import { snapshotPrograms, saveProgram, assignProgram, checkProgram, submitProgram } from "../../infrastructure/mongodb/programs.mjs";
import { getProfessional, saveProfessional, changePassword, requestPasswordReset, resetPassword } from "../../infrastructure/mongodb/professional.mjs";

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
    return json(await cron(await connect()));
  }
  const root = await connect();
  const token = req.cookies.get("pulso_session")?.value;
  if (post && path === "logout") {
    if (token) await signOut(root, token);
    return redirect("/login");
  }
  const type = req.headers.get("content-type")?.split(";")[0];
  if (post && path === "login") {
    if (
      type !== "application/x-www-form-urlencoded" ||
      Number(req.headers.get("content-length")) > 2048
    )
      return fail(400);
    if (!(await limit(root, "login-ip:" + req.headers.get("x-real-ip"), 30)))
      return fail(429);
    const result = await signIn(root, await req.formData());
    return result.token ? redirect("/", result.token) : login(result.status);
  }
  if (post && type !== "application/json") return fail(415);
  const data = post && !["check", "submit"].includes(path) ? await req.json() : null;
  if (post && !["check", "submit"].includes(path) && (!data || typeof data !== "object" || Array.isArray(data))) return fail(400);
  if (post && ["reset-request", "reset-password"].includes(path)) {
    if (!(await limit(root, "reset-ip:" + req.headers.get("x-real-ip"), 10))) return fail(429);
    if (path === "reset-request") return json(await requestPasswordReset(root, data));
    return fail(await resetPassword(root, data));
  }
  if (post && ["check", "submit"].includes(path)) {
    if (!(await limit(root, "survey:" + req.headers.get("x-real-ip"), 90)))
      return fail(429);
    const raw = await req.text();
    if (raw.length > (path === "submit" ? 100000 : 1024)) return fail(413);
    const data = JSON.parse(raw);
    const program = (path === "check" && data.kind === "program") || path === "submit"
      ? (await checkProgram(root, data.token)).status === 200
      : false;
    if (program) {
      const result = path === "check"
        ? await checkProgram(root, data.token)
        : { status: await submitProgram(root, data.token, data.answers) };
      return result.status === 200 ? json({ used: result.used, program: result.program })
        : result.status === 201 ? json({ ok: true }, 201) : fail(result.status);
    }
    const code = await answer(
      root,
      data.token,
      data.answers,
      path === "submit",
      data.routine,
    );
    if (path === "check" && [200, 409].includes(code))
      return json({ used: code === 409 });
    return code === 201 ? json({ ok: true }, 201) : fail(code);
  }
  const session = await sessionFor(root, token);
  const expected = req.headers.get("x-pulso-professional");
  if (!session || (expected && expected !== session.professionalId))
    return fail(401);
  const db = workspace(root, session);
  if (!post && path === "professional") return json(await getProfessional(root, session));
  if (post && path === "professional") {
    if (data.action === "save") {
      const profile = await saveProfessional(root, session, data);
      return profile ? json(profile) : fail(422);
    }
    if (data.action === "password") {
      const result = await changePassword(root, session, data);
      return result.status === 200 ? json({ ok: true }) : fail(result.status);
    }
    return fail(422);
  }
  if (!post && path === "team") {
    const members = await listTeam(root, session);
    return members ? json(members) : fail(403);
  }

  const id = data?.id;
  if (
    post &&
    !(path === "profiles" && id === undefined) &&
    !(path === "profile" && data.action === "create") &&
    path !== "professional" &&
    path !== "programs" &&
    (typeof id !== "string" || !/^PAC-[A-Z0-9]+$/.test(id))
  )
    return fail(422);
  const file = !post && /^file\/(PAC-[A-Z0-9]+)\/(\d+)$/.exec(path);
  let out;
  if (file) {
    const doc = await attachment(db, file[1], file[2]);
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
          profiles: () => readProfile(db, data),
          results: () => results(db,id),
          calendar: () => calendar(db, data),
          invite: () => invite(db, id),
          once: () => sendOnce(db, data),
          plan: () => plan(db, data),
          review: () => review(db, data),
          contact: () => contact(db, id),
          programs: async () => {
            if (data.action === "save") return saveProgram(db, data.program);
            if (data.action === "assign") return assignProgram(db, data);
          },
        }
      : {
          profiles: () => directory(db),
          calendar: () => calendar(db),
          results: async () => summarizeResults(await results(db)),
          tracking: async () => ({ ...(await snapshot(db)), ...(await snapshotPrograms(db)) }),
        };
    if (!Object.hasOwn(actions, path)) return fail(404);
    const result = await actions[path]();
    if (!result) return fail(422);
    out = json(result);
  }

  if (!post || path === "contact" || path === "profiles" || path === "results")
    await audit(db, file ? "file" : path, file ? file[1] : id);
  out.headers.set("X-Session-Expires", String(session.expires));
  return out;
}
async function handle(req, { params }) {
  let res;
  const path = (await params).path.join("/");
  try {
    res = await dispatch(req, path);
  } catch (error) {
    res = fail(error instanceof SyntaxError ? 400 : 503);
  }
  if (path === "login" && res.status >= 400) res = login(res.status);
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "same-origin");
  return res;
}
export { handle as GET, handle as POST };
