const fs = require("node:fs");
const path = require("node:path");
const { X509Certificate } = require("node:crypto");
const { createSecureContext } = require("node:tls");

if (process.env.PULSO_TEST) {
  console.error(
    "Quitá PULSO_TEST para verificar la configuración de producción.",
  );
  process.exit(1);
}
const vault = require("../src/infrastructure/vault.cjs");
const {
  accountPath,
  access,
} = require("../src/infrastructure/http/access.cjs");
const { check } = require("../src/infrastructure/operations.cjs");

function verify(label, action, hint) {
  try {
    action();
    console.log("OK", label);
  } catch {
    console.error("PENDIENTE", label, "·", hint);
    process.exitCode = 1;
  }
}

verify(
  "Compilación del panel",
  () => {
    fs.accessSync(path.resolve(".next/BUILD_ID"), fs.constants.R_OK);
  },
  "Ejecutá npm run build.",
);

verify(
  "Controlador SQLite cifrado",
  () => {
    const Database = require("better-sqlite3-multiple-ciphers");
    const db = new Database(":memory:");
    try {
      if (db.pragma("cipher", { simple: true }) !== "chacha20") throw Error();
    } finally {
      db.close();
    }
  },
  "Revisá la versión de Node y ejecutá npm ci en el equipo de destino.",
);

verify(
  "Cuenta y clave maestra",
  () => {
    const account = vault.unseal(
      fs.readFileSync(accountPath, "utf8"),
      vault.master(),
    );
    if (
      (account.username !== undefined && !account.username) ||
      !account.salt ||
      !/^[a-f0-9]{64}$/.test(account.hash)
    )
      throw Error();
    access(account);
  },
  fs.existsSync(accountPath) || fs.existsSync(vault.root)
    ? "Revisá los archivos de acceso y recuperá la clave original. No generes otra."
    : "Ejecutá npm run auth:init en una terminal privada.",
);

verify(
  "Certificado y clave HTTPS para 127.0.0.1",
  () => {
    const config = vault.tls();
    createSecureContext(config);
    const cert = new X509Certificate(config.cert);
    if (
      !cert.checkIP("127.0.0.1") ||
      Date.now() < Date.parse(cert.validFrom) ||
      Date.now() >= Date.parse(cert.validTo)
    )
      throw Error();
    if (cert.verify(cert.publicKey))
      console.warn("AVISO Certificado autofirmado de prueba.");
  },
  "Revisá localhost.crt y localhost.key en .pulso. Para pruebas locales usá npm run tls:local.",
);

if (fs.existsSync(vault.root)) {
  verify(
    "Integridad de las tres bases",
    () => check(vault.root, vault.master()),
    "Conservá los archivos y verificá la clave y la última copia.",
  );
} else {
  console.log(
    "INFO No hay bases de producción. El primer inicio creará bases vacías.",
  );
}
if (!process.exitCode)
  console.log(
    "Configuración local verificada. Confirmá la confianza del certificado en el navegador.",
  );
