import { fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { installWebModel } from "../src/infrastructure/mongodb/web-model.mjs";
import access from "../src/infrastructure/http/access.cjs";

const port = Number(process.env.PORT || 3180);
const url = "http://127.0.0.1:" + port;
const mongo = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: "wiredTiger" },
});
const uri = mongo.getUri();
const client = new MongoClient(uri);
try {
  await installWebModel(client.db("pulso_demo"));
} finally {
  await client.close();
}
const encoded = (entry) =>
  Buffer.from(JSON.stringify(entry.account)).toString("base64url");
await mkdir("storage", { recursive: true });
const credentialsPath = "storage/admin-demo-credentials.json";
let credentials;
try {
  credentials = JSON.parse(await readFile(credentialsPath, "utf8"));
  if (
    !credentials.admin?.account?.hash ||
    !credentials.admin?.password ||
    !credentials.professional?.account?.hash ||
    !credentials.professional?.password
  )
    throw Error("Credenciales locales inválidas");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  const admin = await access.enroll("admin");
  const professional = await access.enroll();
  credentials = { admin, professional };
  await writeFile(credentialsPath, JSON.stringify(credentials), {
    mode: 0o600,
  });
}
const { admin, professional } = credentials;
await writeFile(
  "storage/admin-demo.txt",
  [
    "Pulso local · Solo para datos ficticios. Estas credenciales se conservan entre reinicios.",
    url + "/admin",
    "admin",
    admin.password,
    url + "/login",
    "profesional",
    professional.password,
  ].join("\n"),
  { mode: 0o600 },
);
const child = fork(
  "node_modules/next/dist/bin/next",
  ["start", "-H", "127.0.0.1", "-p", String(port)],
  {
    env: {
      ...process.env,
      VERCEL: "",
      VERCEL_ENV: "development",
      PULSO_CLOUD: "1",
      PULSO_URL: url,
      MONGODB_URI: uri,
      MONGODB_DB: "pulso_demo",
      PULSO_SEND: "no",
      RESEND_API_KEY: "",
      CRON_SECRET: "",
      PULSO_ACCOUNT: encoded(professional),
      PULSO_ADMIN_ACCOUNT: encoded(admin),
      PULSO_TOKEN_KEY: randomBytes(32).toString("base64url"),
    },
  },
);
console.log(url + "/admin · Accesos locales en storage/admin-demo.txt");
child.once("exit", async (code) => {
  await mongo.stop();
  process.exitCode = code ?? 0;
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => child.kill());
