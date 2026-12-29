import access from "../src/infrastructure/http/access.cjs";
if (!process.stdout.isTTY) throw Error("Usá una terminal privada");
const { account, password } = await access.enroll(process.argv[2] || "admin");
console.log("Usuario", account.username, "Contraseña", password);
console.log(
  "PULSO_ADMIN_ACCOUNT=" +
    Buffer.from(JSON.stringify(account)).toString("base64url"),
);
