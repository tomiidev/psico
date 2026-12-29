import { ActionButton } from "../ActionButton";
import { Fragment, useRef, useEffect } from "react";
import { points, change, pending, fmt } from "../../domain/clinical.mjs";
import { stamp } from "../../domain/calendar.mjs";
import { usePanel } from "../panel/context";
import { Widget } from "../tracking/Tracking";
export function Summary() {
  const { p, review, weeks, setWeeks, dates } = usePanel(),
    data = points(p, weeks, dates, stamp);
  return (
    <>
      {pending(p) && (
        <div className="notice row">
          <div>
            <b>Cambios desde la última sesión</b>
            <br />
            {change(p)}
          </div>
          <ActionButton onClick={review}>Marcar revisado</ActionButton>
        </div>
      )}
      <Widget />
      <section>
        <div className="row">
          <h2>Trayectoria longitudinal</h2>
          <select
            hidden={p.fresh}
            aria-label="Período"
            value={weeks}
            onChange={(e) => setWeeks(+e.target.value)}
          >
            {[4, 8, 12].map((n) => (
              <option key={n} value={n}>
                Base de {n} semanas
              </option>
            ))}
          </select>
        </div>
        <div className="legend">
          <div>
            <span style={{ color: "#7354bb" }}>
              ● PHQ-9　<b>{p.records?.at(-1)?.total ?? p.q[11]}</b>
            </span>
            <small>/ 27</small>
          </div>
          <div>
            <span style={{ color: "#08796e" }}>
              ● Estabilidad interdiaria　<b>{fmt(p.is[11])}</b>
            </span>
            <small>/ 1</small>
          </div>
        </div>
        <Chart data={data} />
        <details>
          <summary>Ver valores y fuentes</summary>
          <p>
            {p.records?.length
              ? "Puntos llenos del formulario y puntos huecos de la base ficticia. Espaciado por registro, no por duración."
              : "PHQ-9 e IS simulados."}{" "}
            Cada línea usa su propia escala. Los huecos indican falta de
            medición.
          </p>
          <table>
            <tbody>
              <tr>
                <th>Registro</th>
                <th>PHQ-9</th>
                <th>IS</th>
              </tr>
              {data.map((d, i) => (
                <tr key={i}>
                  <td>{d.label}</td>
                  <td>{d.q}</td>
                  <td>{fmt(d.is)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>
    </>
  );
}
function Chart({ data }) {
  const n = data.length,
    x = (i) => (n === 1 ? 400 : 48 + (702 * i) / (n - 1)),
    ref = useRef();
  useEffect(() => {
    ref.current.scrollLeft = ref.current.scrollWidth;
  }, [n]);
  return (
    <div className="scroll trajectory" ref={ref}>
      <svg
        style={{ minWidth: Math.max(560, n * 62) }}
        className="chart"
        viewBox="0 0 800 250"
        role="img"
        aria-label="PHQ-9 arriba e IS abajo. Valores en la tabla desplegable."
      >
        {["q", "is"].map((key, j) => {
          const color = j ? "#08796e" : "#7354bb",
            top = 16 + j * 116,
            max = j ? 100 : 27,
            y = (v) => top + 80 * (1 - v / max);
          return (
            <g key={key}>
              {[0, j ? 50 : 15, max].map((v) => (
                <Fragment key={v}>
                  <path
                    d={"M45 " + y(v) + "H755"}
                    stroke="#e7eded"
                    strokeDasharray="4 4"
                  />
                  <text x="2" y={y(v) + 4}>
                    {j ? v / 100 : v}
                  </text>
                </Fragment>
              ))}
              {data.map(({ label, received, [key]: v }, i) => {
                const prev = data[i - 1]?.[key];
                return (
                  <Fragment key={i}>
                    {!j &&
                      (i === n - 1 ||
                        (i % Math.ceil(n / 7) === 0 &&
                          i < n - 1 - Math.floor(n / 10))) && (
                        <text x={x(i)} y="241" textAnchor="middle">
                          {label.split(",")[0].slice(0, 8)}
                        </text>
                      )}
                    {v != null && (
                      <>
                        {prev != null && (
                          <path
                            d={
                              "M" +
                              x(i - 1) +
                              " " +
                              y(prev) +
                              " L" +
                              x(i) +
                              " " +
                              y(v)
                            }
                            stroke={color}
                            strokeWidth="3"
                          />
                        )}
                        <circle
                          cx={x(i)}
                          cy={y(v)}
                          r="4.5"
                          fill={received ? color : "white"}
                          stroke={color}
                          strokeWidth="3"
                        >
                          <title>
                            {label} · {j ? fmt(v) : v}
                          </title>
                        </circle>
                      </>
                    )}
                  </Fragment>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
