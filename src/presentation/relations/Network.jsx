import { useRef, useLayoutEffect, useState } from "react";
import { networkView, geometry } from "../../domain/relations.mjs";
export function Network({ groups, counts, trace, selected }) {
  const { vertices, links, size } = networkView(groups, counts);
  const [positions, move] = useState({}),
    [scale, zoom] = useState(1),
    frame = useRef(),
    drag = useRef();
  vertices.forEach((n) => Object.assign(n, positions[n.index]));
  function reset() {
    move({});
    zoom(Math.max(0.78, Math.min(1, frame.current.clientWidth / size.width)));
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
        y: Math.max(42, Math.min(size.height - 42, d.n.y + dy / scale)),
      },
    }));
  }
  return (
    <>
      <div className="row netTools">
        <small>
          Seleccioná un nodo o una conexión para ver sus notas. Arrastrá los
          nodos para moverlos.
        </small>
        <div className="tools">
          <button
            id="lessZoom"
            aria-label="Alejar"
            onClick={() => zoom(Math.max(0.35, scale - 0.15))}
          >
            −
          </button>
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
      <div ref={frame} className="netWindow">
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
                const text = values.map(
                  (v, j) =>
                    (values.length === 1 ? "" : j ? "B " : "A ") +
                    v +
                    "/" +
                    counts[j],
                );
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
