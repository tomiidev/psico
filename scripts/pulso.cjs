const http = require("node:http");
const next = require("next");
const { fork } = require("node:child_process");
const path = require("node:path");
const {
  accountPath,
  access,
  showLogin,
} = require("../src/infrastructure/http/access.cjs");

const dev = process.argv[2] === "dev";
const demo = dev || process.env.PULSO_TEST === "1";
process.env.PULSO_MODE = demo ? "demo" : "production";
const port = Number(process.env.PORT || 3000);
const hostname = "127.0.0.1";
const listenAddress = !demo && process.env.PULSO_CONTAINER === "1" ? "0.0.0.0" : hostname;
const backend = process.env.PULSO_TEST ? 4899 : 4872;
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();
const paths = new Set([
  "/calendar",
  "/profiles",
  "/results",
  "/tracking",
  "/programs",
  "/profile",
  "/contact",
  "/plan",
  "/invite",
  "/check",
  "/submit",
  "/patient.html",
  "/patient.js",
  "/mobile.css",
]);

async function ensureBackend() {
  const url = "http://" + hostname + ":" + backend;
  const probe = () =>
    fetch(url + "/health", { signal: AbortSignal.timeout(2000) });
  let response;
  try {
    response = await probe();
  } catch (error) {
    if (error.cause?.code !== "ECONNREFUSED") throw error;
    const child = fork(
      path.resolve(__dirname, "../src/infrastructure/http/server.cjs"),
      [],
      {
        env: {
          ...process.env,
          PORT: String(backend),
          ...(process.env.PULSO_TEST ? { PULSO_IP: hostname } : {}),
        },
      },
    );
    process.on("exit", () => child.kill());
    child.on("exit", () => process.exit(1));
    for (let i = 0; i < 50 && !response; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      response = await probe().catch(() => null);
    }
  }
  const health = response?.ok && (await response.json());
  if (
    health?.service !== "pulso-react" ||
    health.mode !== process.env.PULSO_MODE
  ) {
    throw Error("No se pudo verificar el servidor de Pulso en " + url);
  }
}

async function start() {
  if (demo && port === backend) throw Error("Elegí otro puerto para Next.js");
  if (dev) require("./mobile.cjs");
  let auth, api, log, tls;
  const temporary = process.env.PULSO_TEST === "production";
  if (demo) await ensureBackend();
  else {
    const fs = require("node:fs");
    if (process.env.PULSO_TEST && !temporary)
      throw Error("Modo de prueba inválido");
    if (!temporary && !fs.existsSync(accountPath))
      throw Error(
        "Falta configurar el acceso profesional. Ejecutá npm run auth:init en una terminal privada.",
      );
    const vault = require("../src/infrastructure/vault.cjs");
    const key = vault.master();
    tls = vault.tls();
    const accountFile = temporary ? path.join(vault.home, "access.json") : accountPath;
    auth = access(
      vault.unseal(fs.readFileSync(accountFile, "utf8"), key),
      Date.now,
      !!tls,
      async (account) => {
        const temporaryFile = accountFile + ".tmp";
        fs.writeFileSync(temporaryFile, vault.seal(account, key), { mode: 0o600 });
        fs.renameSync(temporaryFile, accountFile);
      },
    );
    if (fs.existsSync(vault.root)) {
      const files = ["seguimientos", "directorio", "auditoria"].map((name) =>
        path.join(vault.root, name + ".sqlite"),
      );
      if (
        files.some((file) => fs.existsSync(file)) &&
        !files.every(
          (file) => fs.existsSync(file) && fs.statSync(file).size > 0,
        )
      )
        throw Error(
          "Conjunto de bases incompleto. Restaurá una copia verificada antes de iniciar.",
        );
    }
    api = require("../src/infrastructure/http/server.cjs");
    {
      const { audit, backup } = require("../src/infrastructure/operations.cjs");
      log = audit(vault.root, key);
      const destination = path.resolve(vault.root, "../backups");
      const snapshot = () => backup(vault.root, destination, key);
      snapshot();
      setInterval(() => {
        try {
          snapshot();
        } catch {
          console.error(
            "Falló la copia diaria de Pulso. Revisá el almacenamiento.",
          );
        }
      }, 86400000).unref();
    }
  }
  await app.prepare();
  const scheme = tls ? "https://" : "http://";
  const server = tls
    ? require("node:https").createServer(tls)
    : http.createServer();
  server
    .on("request", async (req, res) => {
      const host = req.headers.host;
      if (log) {
        try {
          log.observe(req, res, auth.valid(req));
        } catch {
          return res.writeHead(503).end();
        }
      }
      if (
        ![hostname + ":" + port, "localhost:" + port].includes(host) ||
        (req.headers.origin && req.headers.origin !== scheme + host)
      ) {
        return res.writeHead(403).end();
      }
      if (/^\/admin(?:[/?]|$)/.test(req.url)) return res.writeHead(404).end();
      const dataRoute =
        paths.has(req.url) || /^\/file\/PAC-[A-Z0-9]+\/\d+$/.test(req.url);
      const accountRoute = ["/professional", "/reset-request", "/reset-password"].includes(req.url.split("?")[0]);
      if (req.url === "/logout" && (req.method === "GET" || (demo && req.method === "POST")))
        return res.writeHead(303, { Location: "/login" }).end();
      if (demo && req.url === "/login" && req.method === "GET")
        return showLogin(res, 200, true);
      if (!demo) {
        res.setHeader("Cache-Control", "private, no-store");
        res.setHeader("X-Frame-Options", "DENY");
        res.setHeader("Referrer-Policy", "same-origin");
        if (
          req.method !== "GET" &&
          req.method !== "HEAD" &&
          req.headers.origin !== scheme + host
        )
          return res.writeHead(403).end();
        if (req.method === "POST" && ["/login", "/logout"].includes(req.url))
          return auth.submit(req, res).catch(() => res.writeHead(500).end());
        if (req.url === "/login" && req.method === "GET") return showLogin(res);
        if (accountRoute) {
          const route = req.url.split("?")[0];
          const recovery = ["/reset-request", "/reset-password"].includes(route);
          const reply = (status, body) => res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }).end(JSON.stringify(body));
          if (!recovery && !auth.valid(req)) return reply(401, {});
          if (req.method === "GET" && route === "/professional") return reply(200, auth.professional());
          if (req.method !== "POST" || req.headers["content-type"]?.split(";")[0] !== "application/json") return reply(415, {});
          let body = "";
          req.setEncoding("utf8");
          try {
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 4096) return reply(413, {});
            }
            const data = JSON.parse(body);
            if (!data || typeof data !== "object" || Array.isArray(data)) return reply(400, {});
            if (route === "/reset-request") {
              await auth.requestReset(data);
              return reply(200, { ok: true });
            }
            if (route === "/reset-password") {
              const status = await auth.resetPassword(data);
              return reply(status, status === 200 ? { ok: true } : {});
            }
            if (data.action === "save") {
              const profile = await auth.saveProfile(data);
              return profile ? reply(200, profile) : reply(422, {});
            }
            if (data.action === "password") {
              const status = await auth.changePassword(data);
              return reply(status, status === 200 ? { ok: true } : {});
            }
            return reply(422, {});
          } catch { return reply(400, {}); }
        }
        if (!auth.valid(req)) {
          const publicPage = req.method === "GET" && (["/forgot-password", "/reset-password"].includes(req.url.split("?")[0]) || req.url.startsWith("/_next/"));
          if (publicPage) return handle(req, res);
          if (dataRoute || req.method !== "GET")
            return res.writeHead(401).end();
          return res.writeHead(303, { Location: "/login" }).end();
        }
        if (dataRoute) {
          res.setHeader("X-Session-Expires", String(auth.expires()));
          return api(req, res);
        }
      }
      if (req.url === "/index.html")
        return res.writeHead(302, { Location: "/" }).end();
      if (!dataRoute) {
        return handle(req, res);
      }
      const upstream = http.request(
        {
          hostname,
          port: backend,
          path: req.url,
          method: req.method,
          headers: {
            "content-type":
              req.headers["content-type"] || "application/octet-stream",
          },
        },
        (response) => {
          res.writeHead(response.statusCode, response.headers);
          response.pipe(res);
        },
      );
      upstream.on("error", () => res.writeHead(502).end());
      req.pipe(upstream);
    })
    .listen(port, listenAddress, () =>
      console.log("Pulso " + scheme + hostname + ":" + port),
    );
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
if (process.send)
  process.on("message", (message) => {
    if (message === "shutdown") process.exit(0);
  });
