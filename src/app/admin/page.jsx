import { cloud } from "../../infrastructure/mongodb/cloud.mjs";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Console from "./Console";
export const metadata = {
  title: "Administración · Pulso",
  robots: { index: false, follow: false },
};
export default async function Admin() {
  await connection();
  if (!cloud()) notFound();
  return <Console />;
}
