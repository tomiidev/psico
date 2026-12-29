import { DAY, midnight, ymd, stamp } from "./calendar.mjs";
export const fmt = (v) =>
  v == null ? "Sin datos" : (v / 100).toFixed(2).replace(".", ",");
export function change(c) {
  const records = c.recent ?? c.records;
  const count = records?.length;
  if (count) {
    const check = c.check ?? records.some((r) => r.answers[8] > 0);
    return (
      (check ? "Revisar ítem 9 en el desglose · " : "") +
      "Formulario recibido · Último PHQ-9 " +
      records.at(-1).total +
      "/27"
    );
  }
  if (c.fresh) return "";
  if (c.is[11] == null)
    return "Sin registros de actividad en las últimas dos semanas.";
  const a = c.q[11] - c.q[9],
    b = c.is[11] - c.is[9];
  return [
    a >= 4 ? "PHQ-9 subió " + a + " puntos" : "",
    b <= -15 ? "IS bajó " + fmt(-b) : "",
  ]
    .filter(Boolean)
    .join(" y ");
}
export const pending = (c) => !c.archived && change(c) && !c.seen;
export const statusFor = (c) =>
  (c.check ?? c.records?.some((r) => r.answers[8])) && pending(c)
    ? "Revisar ítem 9"
    : c.draft || c.hasNoteDraft
      ? "Borrador en curso"
      : pending(c)
        ? (c.recent ?? c.records)?.length
          ? "Nueva respuesta"
          : c.is[11] == null
            ? "Faltan registros"
            : "Cambio por revisar"
        : c.notes.length || c.hasNotes
          ? "Nota confirmada"
          : c.seen
            ? "Revisado"
            : c.fresh
              ? "Sin mediciones"
              : "Al día";

export function trajectory(patient, weeks, dates = [], now = Date.now()) {
  const records = patient.records ?? [];
  const simulated = !patient.fresh && dates.length > 0 && !records.length;
  const end = simulated ? Date.UTC(2026, 11, 22, 3) : now;
  const start = midnight(ymd(end)) - (weeks * 7 - 1) * DAY;
  const data = simulated
    ? dates
        .map((label, i) => ({
          label,
          q: patient.q[i],
          is: patient.is[i],
          at: end - (dates.length - 1 - i) * 7 * DAY,
        }))
        .slice(-weeks)
    : records
        .filter(
          ({ at, total }) =>
            Number.isFinite(at) &&
            at >= start &&
            at <= end &&
            Number.isInteger(total) &&
            total >= 0 &&
            total <= 27,
        )
        .map(({ at, total, routine }) => ({
          at,
          label: stamp(at),
          q: total,
          ...(routine && { routine, regularity: routine.score }),
        }))
        .sort((a, b) => a.at - b.at);
  return { data, start, end, simulated };
}
