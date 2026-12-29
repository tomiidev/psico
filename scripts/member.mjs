import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import access from "../src/infrastructure/http/access.cjs";
import { initialAccount } from "../src/infrastructure/mongodb/cloud.mjs";
import { primary } from "../src/infrastructure/mongodb/workspace.mjs";

const [action, user, tenantId] = process.argv.slice(2);
const { MONGODB_DB: name, MONGODB_URI: uri } = process.env;
if (
  !process.stdout.isTTY ||
  !uri ||
  !name ||
  !user ||
  !["create", "add", "disable"].includes(action)
)
  throw Error(
    "Usá una terminal privada con la configuración cloud y create USUARIO, add USUARIO CONSULTORIO o disable USUARIO.",
  );
const username = user.trim().toLowerCase();
if (username === (initialAccount().username ?? "profesional"))
  throw Error("Usuario inicial reservado");
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
try {
  const db = client.db(name);
  const members = db.collection("web_members");
  if (!(await members.indexExists("professionalId_1")))
    throw Error("Instalá el esquema multitenant");
  if (action === "disable") {
    const result = await members.updateOne(
      { _id: username, active: true },
      { $set: { active: false } },
    );
    if (!result.matchedCount) throw Error("Usuario activo inexistente");
    const member = await members.findOne(
      { _id: username },
      { projection: { professionalId: 1 } },
    );
    await db.collection("web_auth").deleteOne({ _id: member.professionalId });
    console.log("Acceso desactivado");
  } else {
    const owner = action === "create";
    if (
      !owner &&
      tenantId !== primary.tenantId &&
      (!tenantId ||
        !(await members.findOne({ tenantId, role: "owner", active: true })))
    )
      throw Error("Consultorio inexistente");
    const { account, password } = await access.enroll(username);
    const member = {
      _id: username,
      account,
      professionalId: randomUUID(),
      tenantId: owner ? randomUUID() : tenantId,
      role: owner ? "owner" : "clinician",
      active: true,
    };
    try {
      await members.insertOne(member);
    } catch (error) {
      if (error.code === 11000) throw Error("Usuario en uso");
      throw error;
    }
    console.log(
      "Consultorio",
      member.tenantId,
      "Usuario",
      username,
      "Contraseña",
      password,
    );
  }
} finally {
  await client.close();
}
