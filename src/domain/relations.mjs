import { ymd } from "./calendar.mjs";
export const eventKey = (s) =>
  s.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase();
export const shortDay = (d) => d.split("-").reverse().join("/");
export function sequences(p) {
  const rows = p.notes
    .filter((n) => n.path)
    .map((n) => ({ ...n, day: n.sessionDay || ymd(n.at) }));
  if (p.path)
    rows.push({
      path: p.path,
      body: p.note,
      date: "8 dic",
      day: "2026-12-08",
      sample: true,
    });
  return rows.sort((a, b) => b.day.localeCompare(a.day));
}

export function samplePeriods() {
  return [
    [
      "11-03",
      "Pantallas de noche",
      "Acostarse tarde",
      "Se quedó mirando videos y se acostó pasada la medianoche.",
    ],
    [
      "11-10",
      "Acostarse tarde",
      "Cansancio",
      "Se durmió tarde y sintió cansancio al levantarse.",
    ],
    [
      "11-17",
      "Pantallas de noche",
      "Acostarse tarde",
      "Usó el celular en la cama y retrasó el descanso.",
    ],
    [
      "11-24",
      "Acostarse tarde",
      "Cansancio",
      "Después de otra noche corta refirió cansancio durante la mañana.",
    ],
    [
      "12-01",
      "Acostarse tarde",
      "Cansancio",
      "Se acostó tarde el domingo y notó cansancio el lunes.",
    ],
    [
      "12-08",
      "Pausa al terminar",
      "Caminata",
      "Hizo una pausa al cerrar la computadora y salió a caminar.",
    ],
    [
      "12-15",
      "Pausa al terminar",
      "Caminata",
      "Repitió la pausa después del trabajo y caminó por el barrio.",
    ],
    [
      "12-22",
      "Pausa al terminar",
      "Caminata",
      "Al cerrar la jornada descansó unos minutos y salió a caminar con una amiga.",
    ],
  ]
    .reverse()
    .map(([d, a, b, body]) => ({
      day: "2026-" + d,
      path: [a, b],
      sample: true,
      body,
    }));
}

export function comparePatterns(rows, split, single) {
  const patterns = new Map(),
    totals = [new Set(), new Set()];
  rows.forEach(({ day, path }, i) => {
    const side = day < split ? 0 : 1;
    totals[side].add(day);
    const parts = single
      ? path.map((t) => [t])
      : path.slice(1).map((t, j) => [path[j], t]);
    for (const labels of parts) {
      const key = JSON.stringify(labels.map(eventKey));
      if (!patterns.has(key))
        patterns.set(key, {
          labels,
          dates: [new Set(), new Set()],
          ids: new Set(),
        });
      const item = patterns.get(key);
      item.dates[side].add(day);
      item.ids.add(i);
    }
  });
  const groups = [[], [], []];
  for (const item of patterns.values()) {
    const [a, b] = item.dates.map((set) => set.size);
    groups[!a ? 0 : b ? 1 : 2].push({ ...item, a, b });
  }
  return { groups, counts: totals.map((set) => set.size) };
}

export function arrangeNetwork(nodes, edges) {
  const remaining = new Set(nodes),
    levels = [];
  const incoming = new Map(nodes.map((n) => [n, 0]));
  const outgoing = new Map(nodes.map((n) => [n, []]));
  for (const { from, to } of edges) {
    outgoing.get(from).push(to);
    incoming.set(to, incoming.get(to) + 1);
  }
  let ready = nodes.filter((n) => !incoming.get(n));
  let largest = 0;
  const order = remaining.values();
  while (remaining.size) {
    // Break cycles in insertion order when there is no source.
    if (!ready.length) ready.push(order.next().value);
    levels.push(ready);
    largest = Math.max(largest, ready.length);
    const next = [];
    for (const n of ready) {
      remaining.delete(n);
      for (const to of outgoing.get(n)) {
        const count = incoming.get(to) - 1;
        incoming.set(to, count);
        if (!count && remaining.has(to)) next.push(to);
      }
    }
    ready = next;
  }
  const top = edges.some(({ from, to }) => from === to) ? 80 : 32;
  const height = Math.max(310, largest * 158 + top + 32);
  const width = Math.max(610, 224 + (levels.length - 1) * 316);
  levels.forEach((level, j) =>
    level.forEach((n, i) => {
      n.x =
        levels.length === 1
          ? width / 2
          : 112 + (j * (width - 224)) / (levels.length - 1);
      n.y = top + ((height - top - 32) * (i + 0.5)) / level.length;
    }),
  );
  return { width, height };
}

export function chronology(rows) {
  const days = [...new Set(rows.map((n) => n.day))].reverse();
  const events = new Map();
  rows.forEach(({ path, day }, i) =>
    path.forEach((label) => {
      const k = eventKey(label);
      if (!events.has(k))
        events.set(k, { label, days: new Set(), ids: new Set() });
      const e = events.get(k);
      e.days.add(day);
      e.ids.add(i);
    }),
  );
  const recurrent = [...events.values()]
    .filter((e) => e.days.size > 1)
    .sort((a, b) => b.days.size - a.days.size);
  return { days, recurrent };
}
export function networkView(groups, counts) {
  const nodes = new Map(),
    edges = [];
  function node(label, ids) {
    const key = eventKey(label);
    if (!nodes.has(key))
      nodes.set(key, { index: nodes.size, label, ids: new Set(), degree: 0 });
    const n = nodes.get(key);
    ids.forEach((id) => n.ids.add(id));
    n.degree++;
    return n.index;
  }
  groups.forEach((group, status) =>
    group.forEach(({ labels, ids, a, b }) => {
      const [from, to] = labels.map((label) => node(label, ids));
      edges.push({
        from,
        to,
        status,
        ids,
        labels,
        values: counts.length === 1 ? [a] : [a, b],
      });
    }),
  );
  const vertices = Array.from(nodes.values());
  const links = edges.map((e) => ({
    ...e,
    from: vertices[e.from],
    to: vertices[e.to],
    rates: e.values.map((v, i) => v / counts[i]),
  }));
  return { vertices, links, size: arrangeNetwork(vertices, links) };
}
export function geometry(nodes, edges, size, { from: a, to: b, rates }) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const reverse = edges.some((e) => e.from === b && e.to === a);
  const loop = a === b;
  let bend = loop ? -76 : reverse ? (dx > 0 || (!dx && dy > 0) ? -64 : 64) : 0;
  if (!loop && !reverse && Math.abs(dx) > 440) {
    const middle = nodes.filter((n) => (n.x - a.x) * (n.x - b.x) < 0);
    const midY = (a.y + b.y) / 2;
    const options = [-90, 90, -135, 135, -180, 180].filter(
      (d) => midY + d > 29 && midY + d < size.height - 29,
    );
    const clear = options.find((d) =>
      middle.every((n) => {
        const t = (n.x - a.x) / dx;
        return Math.abs(n.y - a.y - t * dy - 4 * t * (1 - t) * d) > 85;
      }),
    );
    bend = clear ?? options[0] ?? 0;
  }
  const cx = (a.x + b.x) / 2,
    cy = (a.y + b.y) / 2 + bend;

  return {
    cx,
    cy,
    paths: rates.map((rate, i) => {
      const offset = rates.length === 1 ? 0 : i ? 12 : -12;
      const side = Math.sign(dx) || 1;
      const horizontal = Math.abs(dx) > Math.abs(dy) * 0.65;
      const x1 = a.x + (horizontal ? side * 79 : offset),
        x2 = b.x - (horizontal ? side * 81 : -offset);
      const y1 = a.y + (horizontal ? offset : Math.sign(dy) * 35),
        y2 = b.y + (horizontal ? offset : -Math.sign(dy) * 37);
      const d = loop
        ? "M" +
          (a.x - 42 + offset) +
          " " +
          (a.y - 35) +
          " c-80 -56 164 -56 84 0"
        : "M" +
          x1 +
          " " +
          y1 +
          " Q" +
          cx +
          " " +
          ((y1 + y2) / 2 + 2 * bend) +
          " " +
          x2 +
          " " +
          y2;

      return { rate, d };
    }),
  };
}
