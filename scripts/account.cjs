const fs = require("node:fs");
const { master, seal, unseal } = require("../src/infrastructure/vault.cjs");
const { dirname } = require("node:path");
const {
  accountPath,
  enroll,
} = require("../src/infrastructure/http/access.cjs");

(async () => {
  const reset = process.argv[2] === "reset";
  if (!process.stdout.isTTY)
    throw Error("Ejecutá este comando en una terminal privada interactiva.");
  if (reset !== fs.existsSync(accountPath))
    throw Error(
      reset ? "Primero ejecutá npm run auth:init." : "La cuenta ya existe.",
    );
  const previous = reset && fs.readFileSync(accountPath, "utf8");
  const protectedAccount = previous && JSON.parse(previous).v === 1;
  const key = master(!protectedAccount);
  if (protectedAccount) unseal(previous, key);
  const { password, account } = await enroll();
  fs.mkdirSync(dirname(accountPath), { recursive: true, mode: 0o700 });
  const temporary = accountPath + ".tmp";
  fs.writeFileSync(temporary, seal(account, key), {
    flag: "wx",
    mode: 0o600,
  });
  fs.renameSync(temporary, accountPath);
  console.log(
    "Guardá la contraseña en tu gestor y registrá la clave en tu app autenticadora.",
  );
  console.log("Contraseña:", password);
  console.log(
    "Clave TOTP de Pulso (6 dígitos, 30 segundos, SHA-1):",
    account.secret,
  );
  console.log("Cerrá esta terminal y reiniciá Pulso.");
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
