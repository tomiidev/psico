import { useRef, useLayoutEffect, useState } from "react";
import { networkView, geometry } from "../../domain/relations.mjs";
export function Network({ groups, counts, trace, selected, onShowNotes }) {
  const { vertices, links, size } = networkView(groups, counts);
  const dates = counts.reduce((a, b) => a + b, 0);
  const [positions, move] = useState({}),
    [list, setList] = useState(false),
    [scale, zoom] = useState(1),
    frame = useRef(),
    drag = useRef();
  vertices.forEach((n) => Object.assign(n, positions[n.index]));
  function reset() {
    move({});
    zoom(Math.max(0.9, Math.min(1, frame.current.clientWidth / size.width)));
    frame.current.scrollTo(0, 0);
  }
  useLayoutEffect(reset, [size.width, size.height]);
  const neighbors = new Set();
  links.forEach(({ from, to }, i) => {
    const keys = ["e" + i, "v" + from.index, "v" + to.index];
    if (keys.includes(selected)) keys.forEach((key) => neighbors.add(key));
  });
  function attrs(key, ids, name) {
    return trace(
      key,
      ids,
      name,
      neighbors.size ? neighbors.has(key) : undefined,
    );
  }
  const curves = links.map((link) => geometry(vertices, links, size, link));
  function frequencies(values) {
    return values.map(
      (v, j) =>
        (values.length === 1 ? "" : j ? "B " : "A ") +
        v +
        " de " +
        counts[j] +
        (counts[j] === 1 ? " fecha" : " fechas"),
    );
  }
  const edge = links.find((_, i) => selected === "e" + i);
  const vertex = vertices.find((n) => selected === "v" + n.index);
  const incident =
    vertex && links.filter((l) => l.from === vertex || l.to === vertex).length;
  const focus = edge || vertex;
  function start(e, n) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, n, moved: false };
  }
  function shift(e) {
    const d = drag.current;
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    move((prev) => ({
      ...prev,
      [d.n.index]: {
        x: Math.max(84, Math.min(size.width - 84, d.n.x + dx / scale)),
        y: Math.max(
          links.some((l) => l.from.index === d.n.index && l.from === l.to)
            ? 110
            : 42,
          Math.min(size.height - 42, d.n.y + dy / scale),
        ),
      },
    }));
  }
  return (
    <>
      <div className="mapStats">
        <div>
          <b>{vertices.length}</b>{" "}
          {vertices.length === 1 ? "Evento" : "Eventos"}
        </div>
        <div>
          <b>{links.length}</b> {links.length === 1 ? "Conexión" : "Conexiones"}
        </div>
        <div>
          <b>{dates}</b> {dates === 1 ? "Fecha" : "Fechas"}
        </div>
      </div>
      <div className="row netTools">
        <div
          className="tools mapSwitch"
          role="group"
          aria-label="Vista de relaciones"
        >
          <button aria-pressed={!list} onClick={() => setList(false)}>
            Red
          </button>
          <button aria-pressed={list} onClick={() => setList(true)}>
            Lista
          </button>
        </div>
        <div className="tools" hidden={list}>
          <button
            id="lessZoom"
            aria-label="Alejar"
            onClick={() => zoom(Math.max(0.35, scale - 0.15))}
          >
            −
          </button>
          <output aria-label="Zoom">{Math.round(scale * 100)}%</output>
          <button
            id="moreZoom"
            aria-label="Acercar"
            onClick={() => zoom(Math.min(1.6, scale + 0.15))}
          >
            +
          </button>
          <button id="layoutReset" onClick={reset}>
            Reordenar
          </button>
        </div>
      </div>
      <div className="mapHint">
        <span>
          <b>Antes → Después</b> · Orden en la secuencia
        </span>
        <span>Se cuentan las fechas con secuencias, una vez por día.</span>
        {!list && (
          <span>
            Más grosor = mayor frecuencia
            {counts.length > 1 ? " · Línea punteada = sin registros" : ""}
          </span>
        )}
      </div>
      <div className="mapFocus" aria-live="polite">
        {focus ? (
          <>
            <div>
              <b>{edge ? edge.labels.join(" → ") : vertex.label}</b>
              <small>
                {edge
                  ? (counts.length === 1 ? "Se registró en " : "") +
                    frequencies(edge.values).join(" · ")
                  : incident === 1
                    ? "1 conexión directa"
                    : incident + " conexiones directas"}
              </small>
            </div>
            <button className="link" onClick={onShowNotes}>
              Ver {focus.ids.size} {focus.ids.size === 1 ? "nota" : "notas"} ↓
            </button>
            <button
              className="link"
              onClick={attrs(selected, focus.ids, "").onClick}
            >
              Quitar selección
            </button>
          </>
        ) : (
          <small>
            {list
              ? "Elegí una conexión para ver sus notas."
              : "Elegí un evento o una frecuencia para ver sus notas. Podés arrastrar los eventos."}
          </small>
        )}
      </div>
      {list && (
        <div className="connectionList">
          {links.map(({ labels, ids, status, values }, i) => (
            <button
              key={i}
              {...attrs("e" + i, ids, "connectionRow change" + status)}
            >
              <b>{labels.join(" → ")}</b>
              <span className="frequencyList">
                {frequencies(values).map((label, j) => (
                  <span key={j}>
                    {label}
                    <span className="frequencyTrack">
                      <span
                        style={{ width: (values[j] / counts[j]) * 100 + "%" }}
                      />
                    </span>
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>
      )}
      <div ref={frame} className="netWindow" hidden={list}>
        <div
          className="netSize"
          style={{ width: size.width * scale, height: size.height * scale }}
        >
          <div
            id="network"
            style={{ ...size, transform: "scale(" + scale + ")" }}
          >
            <svg aria-hidden="true">
              {links.map(({ status, ids }, i) => {
                const color = ["#087464", "#6744a6", "#9b5614"][status],
                  marker = "head" + i;
                return (
                  <g
                    key={i}
                    opacity={
                      attrs("e" + i, ids, "").className.includes("dimmed")
                        ? 0.15
                        : 1
                    }
                  >
                    <defs>
                      <marker
                        id={marker}
                        markerUnits="userSpaceOnUse"
                        markerWidth="13"
                        markerHeight="14"
                        refX="12"
                        refY="7"
                        orient="auto"
                      >
                        <path d="M0 0L13 7L0 14Z" fill={color} />
                      </marker>
                    </defs>
                    {curves[i].paths.map(({ rate, d }, j) => (
                      <path
                        key={j}
                        d={d}
                        fill="none"
                        stroke={color}
                        strokeWidth={rate ? 1 + 9 * rate : 1.5}
                        {...(rate
                          ? { markerEnd: "url(#" + marker + ")" }
                          : { strokeDasharray: "4 5", opacity: 0.6 })}
                      />
                    ))}
                  </g>
                );
              })}
            </svg>
            {links.map(
              ({ from, to, status, ids, labels, values, rates }, i) => {
                const text = frequencies(values);
                return (
                  <button
                    key={i}
                    {...attrs("e" + i, ids, "connection change" + status)}
                    data-from={from.index}
                    data-to={to.index}
                    data-rates={rates.join(",")}
                    style={{ left: curves[i].cx, top: curves[i].cy }}
                    aria-label={labels.join(" → ") + " · " + text.join(", ")}
                  >
                    {text.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </button>
                );
              },
            )}
            {vertices.map((n) => (
              <button
                key={n.index}
                {...attrs(
                  "v" + n.index,
                  n.ids,
                  "vertex" + (n.degree > 1 ? " hub" : ""),
                )}
                title={n.label}
                style={{ left: n.x, top: n.y }}
                onPointerDown={(e) => start(e, n)}
                onPointerMove={shift}
                onClickCapture={(e) => {
                  if (drag.current?.moved && e.detail) e.stopPropagation();
                  drag.current = null;
                }}
              >
                <b>{n.label}</b>
                <small>
                  {n.ids.size}
                  {n.ids.size === 1 ? " nota" : " notas"}
                </small>
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
