import { connection } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  cloud,
  configured,
  connect,
  sessionFor,
} from "../infrastructure/mongodb/cloud.mjs";
import Workspace from "./Workspace";
import fixtures from "../infrastructure/demo/fixtures.cjs";
import { directory } from "../infrastructure/demo/directory.mjs";

export default async function Home() {
  await connection();
  if (cloud()) {
    const token = (await cookies()).get("pulso_session")?.value;
    if (!configured() || !token || !(await sessionFor(await connect(), token)))
      redirect("/login");
    return <Workspace cloud />;
  }
  const demo = process.env.PULSO_MODE === "demo";
  return <Workspace sample={demo ? { ...fixtures, directory } : null} />;
}
