import { MongoClient } from "mongodb";
import { readFileSync, writeFileSync } from "node:fs";
const { uri, db } = JSON.parse(readFileSync(0, "utf8").trim());
let client;
try {
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  await client.db(db).command({ ping: 1 });
  await client
    .db(db)
    .collection("web_charts")
    .findOne({ _id: "connection-check" }, { projection: { _id: 1 } });
  writeFileSync(
    ".env.local",
    "MONGODB_URI=" + uri + "\nMONGODB_DB=" + db + "\n",
    { flag: "wx", mode: 0o600 },
  );
  console.log(
    "Atlas conectado. Lectura verificada. Variables guardadas en .env.local.",
  );
} catch (e) {
  console.error(
    e.code === 18 || e.code === 8000
      ? "Revisá usuario y contraseña."
      : e.code === 13
        ? "Revisá los permisos de lectura."
        : "Revisá el acceso de red en Atlas y los permisos del archivo local.",
  );
  process.exitCode = 1;
} finally {
  await client?.close();
}
