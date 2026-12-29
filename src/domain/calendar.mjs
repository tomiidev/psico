export const DAY = 86400000,
  MIN = 60000;
export const uy = (t) => new Date(t - 10800000).toISOString();
export const ymd = (t) => uy(t).slice(0, 10);
export const hm = (t) => uy(t).slice(11, 16);
export const midnight = (d) => Date.parse(d + "T00:00:00-03:00");
export const today = () => midnight(ymd(Date.now()));
export const dayName = (t, long = false) =>
  new Date(t).toLocaleDateString("es-UY", {
    timeZone: "America/Montevideo",
    weekday: long ? "long" : "short",
    day: "numeric",
    month: long ? "long" : "short",
    year: long ? "numeric" : undefined,
  });
export const stamp = (t) =>
  new Date(t).toLocaleString("es-UY", {
    timeZone: "America/Montevideo",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
export const localDate = (t) =>
  new Date(t - 10800000).toISOString().slice(0, 16);
export function schedule(calendar, cases) {
  const onDay = (t) => calendar.rows.filter((r) => ymd(r.start) === ymd(t));
  const upcoming = (c) =>
    calendar.rows.filter(
      (r) => r.id === c.id && r.start + r.minutes * MIN > Date.now(),
    );
  const labelTime = (t) =>
    (ymd(t) === ymd(Date.now()) ? "Hoy" : dayName(t)) + " · " + hm(t);
  const nextLabel = (c) => {
    const r = upcoming(c)[0];
    return r ? labelTime(r.start) : "Sin próxima sesión";
  };
  const clientFor = (r) => cases.find((c) => c.id === r.id) || { id: r.id };
  const periodLabel = (n) =>
    ({ 7: "Semanal", 14: "Cada 2 semanas", 28: "Cada 4 semanas" })[n] ||
    "Consulta única";
  const futureRows = (r) =>
    r.series
      ? calendar.rows.filter((x) => x.series === r.series && x.seq >= r.seq)
      : [r];

  function suggest(d, minutes, skip = [], offsets = [0]) {
    const free = [];
    for (
      let t = d + 8 * 60 * MIN;
      t + minutes * MIN <= d + 20 * 60 * MIN;
      t += 30 * MIN
    ) {
      if (
        t <= Date.now() ||
        offsets.some((delta) =>
          calendar.rows.some(
            (r) =>
              !skip.includes(r.num) &&
              t + delta < r.start + r.minutes * MIN &&
              t + delta + minutes * MIN > r.start,
          ),
        )
      )
        continue;
      free.push(t);
    }
    return free;
  }

  return {
    onDay,
    upcoming,
    labelTime,
    nextLabel,
    clientFor,
    periodLabel,
    futureRows,
    suggest,
  };
}

export const parseLocalDateTime = (value) => Date.parse(value + ":00-03:00");
