const day = 86400000;
module.exports = function planSessions(repository, newId, now = Date.now) {
  return function change({
    id,
    action,
    num,
    scope,
    start,
    minutes,
    period,
    count,
    revision,
    undo,
    attendance,
  }) {
    const reject = (error, conflict) => ({ error, conflict });
    const { version, removed, find, following, active } = repository;
    if (version() !== revision)
      return reject(
        "La agenda cambió. Revisá los horarios e intentá de nuevo.",
      );
    let rows = [],
      cancelKey = null;
    if (action === "attendance") {
      if (
        !["attended", "no_show", null].includes(attendance) ||
        !Number.isInteger(num)
      )
        return reject("Estado de asistencia inválido.");
      const row = find(id, num);
      if (!row || row.start + row.minutes * 60000 > now())
        return reject("Solo se puede registrar una sesión ya finalizada.");
      rows = [{ ...row, attendance }];
    } else if (action === "restore") {
      if (typeof undo !== "string") return reject("Cancelación inválida.");
      rows = removed(undo, id);
      if (!rows.length) return reject("No se encontró la cancelación.");
    } else if (action === "create") {
      if (
        ![0, 7, 14, 28].includes(period) ||
        !Number.isInteger(count) ||
        count < 1 ||
        count > 52 ||
        (!period && count !== 1) ||
        (period && count < 2)
      )
        return reject("Elegí entre 2 y 52 consultas para la serie.");
      const series = period ? newId() : null;
      rows = Array.from({ length: count }, (_, seq) => ({
        id,
        start: start + seq * day * period,
        minutes,
        series,
        seq,
        period,
      }));
    } else {
      if (
        !["move", "cancel"].includes(action) ||
        !["one", "future"].includes(scope) ||
        !Number.isInteger(num)
      )
        return reject("Acción inválida.");
      const first = find(id, num);
      if (!first) return reject("La sesión ya no está disponible.");
      const future = first.series && scope === "future";
      rows = future ? following(first) : [first];
      if (action === "cancel") {
        cancelKey = newId();
      } else {
        const series = future ? newId() : null;
        rows = rows.map((r) => ({
          ...r,
          start: start + (r.start - first.start),
          minutes,
          series,
          period: future ? r.period : 0,
        }));
      }
    }
    if (!cancelKey && action !== "attendance") {
      const skip = new Set(rows.map((r) => r.num));
      const other = active().filter((r) => !skip.has(r.num));
      for (const row of rows) {
        const { start: t, minutes: m } = row;
        if (
          !Number.isSafeInteger(t) ||
          t % 60000 ||
          t < Date.UTC(2000, 0, 1) ||
          t > Date.UTC(2100, 0, 1) ||
          !Number.isInteger(m) ||
          m < 10 ||
          m > 240
        )
          return reject("Revisá la fecha y la duración de 10 a 240 minutos.");
        if (action !== "restore" && t < now())
          return reject("Elegí una hora futura.");
        if (((t + day - 10800000) % day) + m * 60000 > day)
          return reject("La consulta debe terminar en el mismo día.");
        const collision = other.find(
          (r) => t < r.start + r.minutes * 60000 && t + m * 60000 > r.start,
        );
        if (collision)
          return reject(
            "Horario ocupado. No se guardó ningún cambio.",
            collision,
          );
        other.push(row);
      }
    }
    return { rows, cancelKey };
  };
};
