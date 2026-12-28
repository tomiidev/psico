const { enroll } = require("../src/infrastructure/http/access.cjs");
const { randomBytes } = require("node:crypto");
if (!process.stdout.isTTY) throw Error("Usá una terminal privada interactiva");
enroll(process.argv[2]).then(({ password, account }) => {
  console.log("Usuario:", account.username);
  console.log("Contraseña:", password);
  console.log("Variables privadas para Vercel");
  console.log(
    "PULSO_ACCOUNT=" +
      Buffer.from(JSON.stringify(account)).toString("base64url"),
  );
  for (const key of ["PULSO_TOKEN_KEY", "CRON_SECRET"])
    console.log(key + "=" + randomBytes(32).toString("base64url"));
});
