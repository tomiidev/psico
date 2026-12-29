import { MongoClient } from "mongodb";
import { createRequire } from "node:module";
import { seedProgramLibrary } from "../src/infrastructure/mongodb/programLibrary.mjs";
import {
  installWebModel,
  migrateWeb,
  webModel,
} from "../src/infrastructure/mongodb/web-model.mjs";
const { MONGODB_URI: uri, MONGODB_DB: name } = process.env;
if (!uri || !name || ["admin", "local", "config"].includes(name))
  throw Error("Configurá MONGODB_URI y MONGODB_DB en .env.local.");
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
try {
  if (process.argv.includes("--migrate-default"))
    await migrateWeb(client.db(name));
  else await installWebModel(client.db(name));
  const library = createRequire(import.meta.url)("../src/infrastructure/programCatalog.cjs");
  const db = client.db(name);
  await seedProgramLibrary(db, library);
  console.log(
    "Validación web instalada en",
    name,
    Object.keys(webModel).length,
    "colecciones; biblioteca base sincronizada",
  );
} finally {
  await client.close();
}
