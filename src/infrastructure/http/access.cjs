const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
const { TOTP } = require("otpauth");
const accountPath = require("node:path").resolve(
  __dirname,
  "../../../storage/access.json",
);
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 32, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 192 * 1024 * 1024,
  });
const lifetime = 30 * 60 * 1000;

async function enroll() {
  const password = randomBytes(18).toString("base64url");
  const salt = randomBytes(16).toString("hex");
  const hash = (await derive(password, salt)).toString("hex");
  const secret = new TOTP().secret.base32;
  return { password, account: { salt, hash, secret } };
}

function access(account, now = Date.now, secure = false) {
  const otp = new TOTP({ secret: account.secret });
  let session,
    lastStep = -1,
    attempts = [],
    busy = false;
  const valid = (req) =>
    !!session &&
    now() < session.expires &&
    req.headers.cookie?.split(/;\s*/).includes("pulso_session=" + session.id);
  const cookie = (id, seconds) =>
    "pulso_session=" +
    id +
    "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
    seconds +
    (secure ? "; Secure" : "");
  async function login(password, code) {
    const time = now();
    attempts = attempts.filter((t) => time - t < 60000);
    if (busy || attempts.length >= 5) return 429;
    attempts.push(time);
    busy = true;
    try {
      const key = await derive(password, account.salt);
      const step = Math.floor(now() / 30000);
      if (
        !timingSafeEqual(key, Buffer.from(account.hash, "hex")) ||
        step <= lastStep ||
        !/^\d{6}$/.test(code) ||
        otp.validate({ token: code, timestamp: step * 30000, window: 0 }) !== 0
      )
        return 401;
      lastStep = step;
      attempts = [];
      session = {
        id: randomBytes(32).toString("base64url"),
        expires: now() + lifetime,
      };
      return cookie(session.id, lifetime / 1000);
    } finally {
      busy = false;
    }
  }
  async function submit(req, res) {
    const redirect = (location, value) =>
      res
        .writeHead(303, {
          Location: location,
          "Set-Cookie": value,
        })
        .end();
    if (req.url === "/logout") {
      if (valid(req)) session = undefined;
      return redirect("/login", cookie("", 0));
    }
    if (req.headers["content-type"] !== "application/x-www-form-urlencoded")
      return res.writeHead(415).end();
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 1024) return res.writeHead(413).end();
    }
    const form = new URLSearchParams(body);
    const result = await login(
      form.get("password") || "",
      form.get("code") || "",
    );
    if (typeof result === "string") return redirect("/", result);
    return showLogin(res, result);
  }
  return { valid, submit, expires: () => session?.expires };
}

function showLogin(res, status = 200) {
  const message =
    status === 429
      ? "Esperá un minuto antes de volver a intentar."
      : status === 401
        ? "No se pudo iniciar sesión. Revisá la contraseña y usá un código nuevo."
        : "";
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  }).end(`<!doctype html><html lang="es-UY"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Acceso profesional · Pulso</title>
  <style>
  *{box-sizing:border-box}body{margin:0;background:#edf5f3;color:#193b39;font:16px system-ui;display:grid;place-items:center;min-height:100svh}
  main{width:min(420px,94%);padding:36px;background:white;border:1px solid #d6e4df;border-radius:18px}
  b{color:#08776e;font-size:21px}h1{font-size:25px}label{display:block;margin:20px 0 6px}
  input,button{font:inherit;padding:12px;width:100%;border:1px solid #90aaa5;border-radius:8px}
  button{margin:24px 0 14px;background:#08776e;color:white;cursor:pointer}small{color:#45635d}p{color:#973921}
  </style><main><b>Pulso</b><h1>Acceso profesional</h1>
  <form action="/login" method="post">
  <input hidden name="username" value="Profesional" autocomplete="username">
  <label for="password">Contraseña</label><input id="password" name="password" type="password" required autocomplete="current-password">
  <label for="code">Código de la app autenticadora</label>
  <input id="code" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required>
  ${message ? '<p role="alert">' + message + "</p>" : ""}
  <button>Iniciar sesión</button></form><small>La sesión dura 30 minutos. Guardá tus cambios antes de salir.</small></main></html>`);
}
module.exports = { accountPath, enroll, access, showLogin };
