const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { database, derive } = require("./vault.cjs");
const names = ["seguimientos", "directorio", "auditoria"];
const actions = new Set([
  "archive",
  "reactivate",
  "correct",
  "draft",
  "create",
  "personal",
  "clinical",
  "note",
  "document",
  "cancel",
  "move",
  "restore",
]);

function audit(dir, key) {
  const db = database(dir, "auditoria", key);
  db.exec(
    "CREATE TABLE IF NOT EXISTS events(at INTEGER, actor TEXT, operation TEXT, record TEXT, status INTEGER)",
  );
  const add = db.prepare("INSERT INTO events VALUES (?,?,?,?,?)");
  function observe(req, res, signedIn) {
    const file = req.url.match(/^\/file\/(PAC-[A-Z0-9]{1,24})\/(\d+)$/);
    const route = file ? "file" : req.url.split("?")[0].slice(1);
    if (
      !["login", "logout", "profiles", "profile", "professional", "reset-request", "reset-password", "calendar", "file"].includes(
        route,
      )
    )
      return;
    if (route === "login" && req.method === "GET") return;
    const actor = signedIn ? "profesional" : "anónimo";
    const post = req.method === "POST";
    const op = (post ? "POST " : "GET ") + route;
    // Persist the attempt before allowing a write or download.
    if (post || file) add.run(Date.now(), actor, op, file?.[1] ?? null, 0);
    res.once("finish", () => {
      try {
        const action = actions.has(req.auditAction)
          ? "." + req.auditAction
          : "";
        const record = file
          ? file[1] + "/" + file[2]
          : /^PAC-[A-Z0-9]{1,24}$/.test(req.auditId ?? "")
            ? req.auditId
            : null;
        add.run(
          Date.now(),
          route === "login" && res.statusCode === 303 ? "profesional" : actor,
          op + action,
          record,
          res.statusCode,
        );
      } catch {
        console.error("No se pudo completar la auditoría. Se detiene Pulso.");
        process.exit(1);
      }
    });
  }
  return { observe, close: () => db.close() };
}

function signature(dir, key) {
  const mac = crypto.createHmac("sha256", derive(key, "backup"));
  const chunk = Buffer.alloc(1024 * 1024);
  for (const name of names) {
    const fd = fs.openSync(path.join(dir, name + ".sqlite"), "r");
    try {
      mac.update(name + ":" + fs.fstatSync(fd).size + ":");
      let count;
      while ((count = fs.readSync(fd, chunk)))
        mac.update(chunk.subarray(0, count));
    } finally {
      fs.closeSync(fd);
    }
  }
  return mac.digest();
}
function check(dir, key) {
  for (const name of names) {
    const db = database(dir, name, key, true);
    try {
      if (db.pragma("integrity_check", { simple: true }) !== "ok")
        throw Error("Base inconsistente: " + name);
    } finally {
      db.close();
    }
  }
}
function copy(source, destination) {
  for (const name of names) {
    const file = name + ".sqlite";
    fs.copyFileSync(
      path.join(source, file),
      path.join(destination, file),
      fs.constants.COPYFILE_EXCL,
    );
  }
}
function backup(source, parent, key) {
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  const target = path.join(
    parent,
    new Date().toISOString().replaceAll(":", "-") + "-" + crypto.randomUUID(),
  );
  const temp = target + ".partial";
  fs.mkdirSync(temp, { mode: 0o700 });
  const locks = [];
  try {
    for (const name of names) {
      const db = database(source, name, key, true);
      locks.push(db);
      db.exec("BEGIN IMMEDIATE");
    }
    copy(source, temp);
  } finally {
    for (const db of locks) db.close();
  }
  check(temp, key);
  fs.writeFileSync(path.join(temp, "manifest.mac"), signature(temp, key), {
    flag: "wx",
  });
  fs.renameSync(temp, target);
  return target;
}
function restore(source, target, key) {
  if (fs.existsSync(target))
    throw Error("Elegí un directorio nuevo para restaurar.");
  const expected = fs.readFileSync(path.join(source, "manifest.mac"));
  const temp = target + "." + crypto.randomUUID() + ".partial";
  fs.mkdirSync(temp, { mode: 0o700 });
  copy(source, temp);
  if (
    expected.length !== 32 ||
    !crypto.timingSafeEqual(signature(temp, key), expected)
  )
    throw Error("No se pudo verificar la copia.");
  check(temp, key);
  fs.renameSync(temp, target);
}
module.exports = { audit, backup, restore, check };
