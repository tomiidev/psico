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
    const session =
      configured() && token && (await sessionFor(await connect(), token));
    if (!session) redirect("/login");
    return <Workspace cloud professionalId={session.professionalId} />;
  }
  const demo = process.env.PULSO_MODE === "demo";
  return (
    <Workspace
      sample={
        demo
          ? {
              dates: fixtures.dates,
              cases: fixtures.cases.map(({ id, q, is }) => ({
                id,
                q,
                is,
                notes: [],
                seen: false,
              })),
              directory,
            }
          : null
      }
    />
  );
}
