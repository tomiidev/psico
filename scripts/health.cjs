const https = require("node:https");
const fs = require("node:fs");
const { home } = require("../src/infrastructure/vault.cjs");
https.get({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT || 3000),
  path: "/login",
  ca: fs.readFileSync(require("node:path").join(home,"localhost.crt")),
  timeout: 4000,
}, res => {
  res.resume();
  process.exitCode = res.statusCode === 200 ? 0 : 1;
}).on("timeout", function () { this.destroy(); }).on("error", () => { process.exitCode = 1; });
