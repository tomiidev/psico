const { enroll } = require("../src/infrastructure/http/access.cjs");
const { randomBytes } = require("node:crypto");
if (!process.stdout.isTTY) throw Error("Usá una terminal privada interactiva");
enroll().then(({ password, account }) => {
  console.log(
    "Guardá la contraseña y agregá el secreto TOTP a tu autenticador. No compartas esta salida.",
  );
  console.log("Contraseña", password, "\nSecreto TOTP", account.secret);
  console.log("Variables privadas para Vercel");
  console.log(
    "PULSO_ACCOUNT=" +
      Buffer.from(JSON.stringify(account)).toString("base64url"),
  );
  for (const key of ["PULSO_TOKEN_KEY", "CRON_SECRET"])
    console.log(key + "=" + randomBytes(32).toString("base64url"));
});
