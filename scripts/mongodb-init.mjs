import { MongoClient } from "mongodb";
import { installModel } from "../src/infrastructure/mongodb/install.mjs";
import { model } from "../src/infrastructure/mongodb/model.mjs";
const { MONGODB_URI: uri, MONGODB_DB: name } = process.env;
if (!uri || !name || ["admin", "local", "config"].includes(name))
  throw Error("Configurá MONGODB_URI y MONGODB_DB con una base de aplicación.");
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
try {
  await installModel(client.db(name));
  console.log(
    "Modelo Pulso v1 listo en",
    name,
    Object.keys(model).length,
    "colecciones",
  );
} finally {
  await client.close();
}
