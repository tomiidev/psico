const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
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
const lifetime = 24 * 60 * 60 * 1000;

const defaultUsername = "profesional";

async function verify(account, form) {
  const password = form.get("password");
  const username = form.get("username");
  if (!password || password.length > 512 || !username?.trim()) return false;
  const key = await derive(password, account.salt);
  return (
    timingSafeEqual(key, Buffer.from(account.hash, "hex")) &&
    username.trim().toLowerCase() === (account.username ?? defaultUsername)
  );
}

async function enroll(username = defaultUsername) {
  username = username.trim().toLowerCase();
  if (!/^[a-z0-9._@-]{1,80}$/.test(username))
    throw Error("Usuario inválido. Usá hasta 80 letras, números o . _ @ -");
  const password = randomBytes(18).toString("base64url");
  const salt = randomBytes(16).toString("hex");
  const hash = (await derive(password, salt)).toString("hex");
  return { password, account: { salt, hash, username } };
}

function access(account, now = Date.now, secure = false) {
  let session,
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
  async function login(form) {
    const time = now();
    attempts = attempts.filter((t) => time - t < 60000);
    if (busy || attempts.length >= 5) return 429;
    attempts.push(time);
    busy = true;
    try {
      if (!(await verify(account, form))) return 401;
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
    const result = await login(form);
    if (typeof result === "string") return redirect("/", result);
    return showLogin(res, result);
  }
  return { valid, submit, expires: () => session?.expires };
}

function showLogin(res, status = 200, demo = false) {
  const { headers, body } = loginPage(status, demo);
  res.writeHead(status, headers).end(body);
}
function loginPage(status, demo = false) {
  const message =
    status === 503
      ? "El servicio no está disponible. Pedile al administrador que revise la configuración y la migración de la base de datos."
      : status === 400 || status === 403
        ? "No se pudo procesar el ingreso. Volvé a abrir la página desde la dirección oficial de Pulso."
        : status === 429
          ? "Esperá un minuto antes de volver a intentar."
          : status === 401
            ? "No se pudo iniciar sesión. Revisá el usuario y la contraseña."
            : "";
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  };
  const body = `<!doctype html><html lang="es-UY"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Acceso profesional · Pulso</title>
  <style>
  *{box-sizing:border-box}
  body{margin:0;background:#f3f5f7;color:#203440;font:14px/1.5 "Segoe UI",Arial,sans-serif;min-height:100svh;display:grid;grid-template-rows:auto 1fr}
  header{display:flex;align-items:center;gap:10px;padding:10px 18px;background:#193342;color:white;font-size:21px;font-weight:700}
  header span{margin-left:auto;color:#d9e3e9;font-size:13px;font-weight:400}
  main{align-self:center;justify-self:center;width:min(430px,calc(100% - 32px));margin:32px 0;background:white;border:1px solid #d6dfe4;border-top:3px solid #096961}
  section{padding:clamp(20px,6vw,32px)}
  h1{margin:0 0 18px;font-size:24px;line-height:1.25;color:#193342}
  label{display:block;margin:18px 0 6px;font-weight:600}
  input,button{width:100%;padding:10px 12px;font:inherit;font-size:16px;border-radius:0}
  input{color:inherit;border:1px solid #a9bbc4}
  button{margin-top:24px;background:#096961;color:white;cursor:pointer;border:0;font-weight:600}
  button:hover{background:#07554f}
  :focus-visible{outline:2px solid #08776e;outline-offset:3px}
  footer{padding:14px 20px;text-align:center;background:#f7fafb;border-top:1px solid #d6dfe4;color:#49616d;font-size:13px}
  [role=alert]{margin:16px 0 0;padding:10px 12px;background:#fff3ef;color:#8a321d;border-left:3px solid #ac4728}
  </style>
  <header>
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" fill="#08776e"/>
      <path d="M5 18h6l4-10 4 18 4-12 2 4h4" stroke="white" fill="none" stroke-width="2.4" stroke-linejoin="round"/>
    </svg>
    Pulso <span>Seguimiento clínico</span>
  </header>
  <main><section><h1>Acceso profesional</h1>
  ${
    demo
      ? `<form action="/" method="get">
    Podés explorar el panel con datos ficticios.
    <button>Entrar a la demo</button></form>`
      : `<form action="/login" method="post">
  <label for="username">Usuario</label><input id="username" name="username" required maxlength="80" autocomplete="username" autocapitalize="none" spellcheck="false">
  <label for="password">Contraseña</label><input id="password" name="password" type="password" required autocomplete="current-password">
  ${message ? '<p role="alert">' + message + "</p>" : ""}
  <button>Iniciar sesión</button></form>`
  }</section>
  <footer>${demo ? "Modo demo · Sin credenciales" : "La sesión dura 24 horas. Guardá tus cambios antes de salir."}</footer></main></html>`;
  return { headers, body };
}
module.exports = {
  lifetime,
  accountPath,
  enroll,
  access,
  showLogin,
  loginPage,
  verify,
};
