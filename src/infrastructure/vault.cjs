const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const testing = process.env.PULSO_TEST === "production";
const home = testing
  ? path.resolve(process.env.PULSO_TEST_TLS)
  : path.join(require("node:os").homedir(), ".pulso");
const root = testing
  ? path.join(home, "production")
  : path.resolve(__dirname, "../../storage/production");
const keyFile = path.join(home, "master.key");

function master(create = false) {
  if (create && !fs.existsSync(keyFile)) {
    if (fs.existsSync(root))
      throw Error("Recuperá la clave original antes de continuar.");
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    fs.writeFileSync(keyFile, crypto.randomBytes(32), {
      mode: 0o600,
      flag: "wx",
    });
  }
  const key = fs.readFileSync(keyFile);
  if (key.length !== 32) throw Error("Clave maestra inválida.");
  return key;
}
function derive(key, purpose) {
  return Buffer.from(crypto.hkdfSync("sha256", key, "pulso-v1", purpose, 32));
}
function seal(account, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    derive(key, "access"),
    iv,
  );
  const body = Buffer.concat([
    cipher.update(JSON.stringify(account)),
    cipher.final(),
  ]);
  return JSON.stringify({
    v: 1,
    sealed: Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64"),
  });
}
function unseal(text, key) {
  const envelope = JSON.parse(text);
  if (envelope.v !== 1)
    throw Error(
      "Cuenta sin cifrar. Detené el servidor y ejecutá npm run auth:reset.",
    );
  const bytes = Buffer.from(envelope.sealed, "base64");
  const cipher = crypto.createDecipheriv(
    "aes-256-gcm",
    derive(key, "access"),
    bytes.subarray(0, 12),
  );
  cipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([
      cipher.update(bytes.subarray(28)),
      cipher.final(),
    ]).toString(),
  );
}
function database(dir, name, key, existing = false) {
  const Sqlite = require("better-sqlite3-multiple-ciphers");
  const db = new Sqlite(path.join(dir, name + ".sqlite"), {
    fileMustExist: existing,
  });
  try {
    db.pragma("cipher='chacha20'");
    db.key(derive(key, name));
    db.pragma("temp_store=MEMORY");
    if (db.pragma("journal_mode", { simple: true }) !== "delete")
      throw Error("Modo de diario no admitido.");
    db.prepare("SELECT count(*) FROM sqlite_master").get();
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
function tls(directory = home) {
  return {
    cert: fs.readFileSync(path.join(directory, "localhost.crt")),
    key: fs.readFileSync(path.join(directory, "localhost.key")),
    minVersion: "TLSv1.2",
  };
}
module.exports = { master, seal, unseal, database, root, home, derive, tls };
