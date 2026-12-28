import { connection } from "next/server";
import Workspace from "./Workspace";
import fixtures from "../infrastructure/demo/fixtures.cjs";
import { directory } from "../infrastructure/demo/directory.mjs";

export default async function Home() {
  await connection();
  const demo = process.env.PULSO_MODE === "demo";
  return <Workspace sample={demo ? { ...fixtures, directory } : null} />;
}
