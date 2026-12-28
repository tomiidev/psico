import {
  today,
  DAY,
  MIN,
  ymd,
  hm,
  midnight,
  dayName,
} from "../domain/calendar.mjs";
export function initialSlot(row, day, suggest) {
  const d = Math.max(today(), day || today()),
    minutes = row?.minutes || 50,
    start =
      row?.start ||
      suggest(d, minutes)[0] ||
      suggest(d + DAY, minutes)[0] ||
      d + DAY + 540 * MIN;
  return {
    date: ymd(start),
    time: hm(start),
    minutes,
    repeat: 0,
    count: 4,
    scope: "one",
  };
}
export function previewBooking(fields, row, series, suggest) {
  const { date, time, scope } = fields,
    minutes = +fields.minutes,
    period = +fields.repeat,
    count = period ? +fields.count : 1;
  const start = Date.parse(date + "T" + time + ":00-03:00"),
    affected = row ? (scope === "future" ? series : [row]) : [];
  const offsets = row
    ? affected.map((x) => x.start - row.start)
    : Array.from(
        { length: Math.min(52, Math.max(count, 1)) },
        (_, i) => i * period * DAY,
      );
  const slots =
    date && minutes >= 10 && minutes <= 240
      ? suggest(
          midnight(date),
          minutes,
          affected.map((x) => x.num),
          offsets,
        ).slice(0, 6)
      : [];
  const n = row ? affected.length : count,
    end = start + offsets.at(-1);
  const info =
    Number.isFinite(start) && n > 0 && n <= 52
      ? (n === 1
          ? "Una sesión"
          : n + " sesiones · Última el " + dayName(end, true)) +
        " · " +
        hm(start) +
        " a " +
        hm(start + minutes * MIN)
      : "";
  return {
    slots,
    info,
    multiple: offsets.length > 1,
    data: { start, scope, minutes, period, count },
  };
}
export function bookingError({ error, conflict: c }) {
  return (
    error +
    (c
      ? " " +
        dayName(c.start, true) +
        " · " +
        hm(c.start) +
        " a " +
        hm(c.start + c.minutes * MIN)
      : "")
  );
}
