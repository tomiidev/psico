export const fmt = (v) =>
  v == null ? "Sin datos" : (v / 100).toFixed(2).replace(".", ",");
export function change(c) {
  const count = c.records?.length;
  if (count) {
    const check = c.records.some((r) => r.answers[8] > 0);
    return (
      (check ? "Revisar ítem 9 en el desglose · " : "") +
      "Formulario recibido · Último PHQ-9 " +
      c.records.at(-1).total +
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
  c.records?.some((r) => r.answers[8]) && pending(c)
    ? "Revisar ítem 9"
    : c.draft
      ? "Borrador en curso"
      : pending(c)
        ? c.records?.length
          ? "Nueva respuesta"
          : c.is[11] == null
            ? "Faltan registros"
            : "Cambio por revisar"
        : c.notes.length
          ? "Nota confirmada"
          : c.seen
            ? "Revisado"
            : c.fresh
              ? "Sin mediciones"
              : "Al día";
export function points(p, weeks, dates, stamp) {
  const fixed = p.fresh
    ? []
    : dates
        .map((label, i) => ({
          label,
          q: p.q[i],
          is: p.is[i],
          at: Date.UTC(2026, 11, 22 - 7 * (11 - i), 3),
        }))
        .slice(-weeks);
  return fixed
    .concat(
      (p.records || []).map((r) => ({
        label: stamp(r.at),
        q: r.total,
        is: null,
        at: r.at,
        received: true,
      })),
    )
    .sort((a, b) => a.at - b.at);
}
