const { scoreRoutine } = require("../../domain/routine.cjs");
const { validAnswers } = require("../../domain/followup.cjs");
const http = require("node:http"),
  fs = require("node:fs"),
  os = require("node:os"),
  qr = require("qrcode");
if (fs.existsSync(__dirname + "/../../../.env") && !process.env.PULSO_TEST)
  process.loadEnvFile(__dirname + "/../../../.env");
const demo = process.env.PULSO_MODE === "demo";
if (!demo && require.main === module)
  throw Error("El servicio de producción requiere el acceso de npm start.");
const ids = new Set(
  demo ? require("../demo/fixtures.cjs").cases.map((c) => c.id) : [],
);
const ip = !demo
  ? "127.0.0.1"
  : process.env.PULSO_IP ||
    Object.values(os.networkInterfaces())
      .flat()
      .find((x) => x.address.startsWith("192.168."))?.address ||
    "127.0.0.1";
const publicSurvey =
  demo &&
  !process.env.PULSO_TEST &&
  process.env.PULSO_URL?.startsWith("https://")
    ? new URL(process.env.PULSO_URL)
    : null;
const port = Number(process.env.PORT || 4872);
const store = require("../sqlite/store.cjs")(
  "http://" + ip + ":" + port,
  demo
    ? process.env.PULSO_TEST
      ? ""
      : undefined
    : require("../vault.cjs").root,
  demo && !process.env.PULSO_TEST ? process.env : {},
  {
    seedDemo: demo,
    key: demo ? undefined : require("../vault.cjs").master(),
  },
);
const schedule = () =>
  store.tick().catch(() => console.error("Error del programador"));
if (demo) {
  setInterval(schedule, 10000);
  setTimeout(schedule, 1000);
}
const assets = ["/patient.html", "/patient.js", "/mobile.css"];

function handler(local, publicURL) {
  return async (req, res) => {
    const send = (status, data, type = "application/json") => {
      res.writeHead(status, {
        "Content-Type": type + "; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; script-src 'self' " +
          (local ? "'unsafe-inline'" : ""),
      });
      res.end(type === "application/json" ? JSON.stringify(data) : data);
    };
    try {
      const host = !demo
        ? req.headers.host
        : publicURL?.host || (local ? "127.0.0.1" : ip) + ":" + port;
      if (
        req.headers.host !== host ||
        (req.headers.origin &&
          req.headers.origin !==
            (publicURL?.origin ||
              (req.socket.encrypted ? "https://" : "http://") + host))
      )
        return send(403, {});
      const path = req.url === "/" ? "/index.html" : req.url;
      if (
        !demo &&
        !["/calendar", "/profiles", "/profile", "/health"].includes(path) &&
        !/^\/file\/PAC-[A-Z0-9]+\/\d+$/.test(path)
      )
        return send(404, {});
      if (req.method === "GET") {
        if (local && path === "/calendar")
          return send(200, store.agenda.list());
        if (local && path === "/profiles") return send(200, store.directory());
        const match = local && path.match(/^\/file\/(PAC-[A-Z0-9]+)\/(\d+)$/);
        if (match) {
          const pdf = store.file(match[1], Number(match[2]));
          if (!pdf) return send(404, {});
          res.setHeader(
            "Content-Disposition",
            'attachment; filename="documento-' + match[2] + '.pdf"',
          );
          return send(200, pdf, "application/octet-stream");
        }
        if (local && path === "/results") {
          const { summarizeResults } =
            await import("../../application/resultSummary.mjs");
          return send(200, summarizeResults(store.results()));
        }
        if (local && path === "/tracking") return send(200, store.snapshot());
        if (local && path === "/health")
          return send(200, {
            service: "pulso-react",
            mode: demo ? "demo" : "production",
          });
        if (assets.includes(path))
          return send(
            200,
            fs.readFileSync(__dirname + "/../../../.mobile" + path),
            path.endsWith("js")
              ? "text/javascript"
              : path.endsWith("css")
                ? "text/css"
                : "text/html",
          );
      }
      if (
        req.method !== "POST" ||
        req.headers["content-type"] !== "application/json"
      )
        return send(404, {});
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (
          body.length >
          (local && path === "/profile"
            ? 7500000
            : local && path === "/profiles"
              ? 65536
              : local && path === "/programs"
                ? 100000
                : path === "/submit"
                  ? 150000
                  : 1024)
        )
          return send(413, {});
      }
      const data = JSON.parse(body),
        { id, token, answers } = data;
      const knownPatient =
        local && typeof id === "string" && (ids.has(id) || store.known(id));
      if (knownPatient && path === "/results")
        return send(200, store.results(id));
      if (local && path === "/profiles") {
        if (data.duplicates)
          return send(200, store.duplicates(data.duplicates, id));
        if (id !== undefined) {
          if (!knownPatient) return send(404, {});
          const fixture =
            demo &&
            require("../demo/fixtures.cjs").cases.find((c) => c.id === id);
          req.auditId = id;
          return send(200, { ...fixture, ...store.profiles(id)[id] });
        }
        if (typeof data.query !== "string") return send(422, {});
        const { sidebarPage } = await import("../../application/sidebar.mjs");
        const rows = new Map();
        if (demo) {
          const { directory } = await import("../demo/directory.mjs");
          for (const id of ids) rows.set(id, { id, name: directory[id] });
        }
        const directoryRequest = Number.isInteger(data.group);
        for (const row of directoryRequest
          ? Object.values(store.directory())
          : store.sidebarRows())
          rows.set(row.id, {
            ...row,
            name: row.name || rows.get(row.id)?.name,
          });
        if (demo && directoryRequest && Array.isArray(data.drafts)) {
          for (const id of data.drafts) {
            const row = rows.get(id);
            if (row) row.hasNoteDraft = true;
          }
        }
        // Demo reviews live only in the current browser session.
        const pending = new Set(
          demo && Array.isArray(data.pending) ? data.pending : [],
        );
        return send(200, sidebarPage([...rows.values()], data, pending));
      }
      const known = knownPatient;
      req.auditAction = data.action;
      if (known) req.auditId = id;
      if (known && path === "/calendar") {
        if (store.archived(id)) return send(409, {});
        const result = store.agenda.change(data);
        if (result.error) req.auditAction = undefined;
        return send(200, result);
      }
      if (local && path === "/profile" && (known || data.action === "create")) {
        const result = store.update(data);
        if (result?.id) req.auditId = result.id;
        return result ? send(200, result) : send(422, {});
      }
      if (local && path === "/contact")
        return known ? send(200, { email: store.contact(id) }) : send(400, {});
      if (local && path === "/programs") {
        if (data.action === "save")
          return send(200, store.saveProgram(data.program) || {});
        if (data.action === "assign" && known)
          return send(
            200,
            (await store.assignProgram({
              id,
              programId: data.programId,
              email: data.email,
              contactConsent: data.contactConsent,
            })) || {},
          );
        return send(422, {});
      }
      if (local && known && path === "/plan") {
        if (!store.plan(data)) return send(422, {});
        schedule();
        return send(200, { ok: true });
      }
      if (local && path === "/invite" && known) {
        const key = store.issue(id, "QR", Date.now());
        const base = publicSurvey?.origin ?? "http://" + ip + ":" + port;
        const url = base + "/patient.html#" + key;
        return send(200, {
          url,
          qr: await qr.toDataURL(url, { width: 240, margin: 2 }),
          local: !publicSurvey && ip === "127.0.0.1",
        });
      }
      if (!demo) return send(404, {});
      const item = store.lookup(token);
      if (!item || item.expires < Date.now()) return send(410, {});
      if (path === "/check")
        return send(
          200,
          item.kind === "Programa"
            ? {
                used: !!(item.state === "Respondido"),
                program: store.programFor(token)?.program,
              }
            : { used: !!(item.state === "Respondido") },
        );
      if (path !== "/submit") return send(404, {});
      if (item.state === "Respondido") return send(409, {});
      if (item.kind === "Programa")
        return store.submitProgram(token, data.answers)
          ? send(201, { ok: true })
          : send(422, {});
      const routine = scoreRoutine(data.routine);
      if ((data.routine !== undefined && !routine) || !validAnswers(answers))
        return send(422, {});
      if (!store.submit(token, answers, Date.now(), routine))
        return send(409, {});
      return send(201, { ok: true });
    } catch {
      send(400, {});
    }
  };
}
if (!demo) module.exports = handler(true);
else
  http
    .createServer(handler(true))
    .listen(port, "127.0.0.1", () =>
      console.log("Servicio local http://127.0.0.1:" + port),
    );
if (ip !== "127.0.0.1")
  http
    .createServer(handler(false))
    .listen(port, ip, () => console.log("Formulario móvil en " + ip));

if (publicSurvey) {
  http.createServer(handler(false, publicSurvey)).listen(port + 2, "127.0.0.1");
}
