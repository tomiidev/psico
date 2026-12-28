import { connection } from "next/server";
import { notFound } from "next/navigation";
import "./demo.css";
import { listAppointments } from "../../application/listAppointments.mjs";
import { demoAppointments } from "../../infrastructure/demo/appointments.mjs";
import { DailyDirectory } from "../../presentation/agenda/DailyDirectory";

export default async function Home() {
  await connection();
  if (process.env.PULSO_MODE !== "demo") notFound();
  const date = "2026-12-22";
  const appointments = await listAppointments(demoAppointments, date);
  return <DailyDirectory appointments={appointments} date={date} />;
}
