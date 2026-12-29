import { ActionButton } from "../ActionButton";
import { Fragment, useRef, useEffect } from "react";
import { trajectory, change, pending, fmt } from "../../domain/clinical.mjs";
import { ymd } from "../../domain/calendar.mjs";
import { usePanel } from "../panel/context";
import { Widget } from "../tracking/Tracking";
export function Summary() {
  const { p, review, weeks, setWeeks, dates, demo } = usePanel(),
    series = trajectory(p, weeks, demo ? dates : []),
    { data, simulated, start, end } = series,
    latest = data.at(-1),
    lastRoutine = data.findLast((d) => d.regularity != null);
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

      <section className="trajectorySummary">
        <div className="row">
          <h2>Trayectoria longitudinal</h2>
          <select
            aria-label="Período"
            value={weeks}
            onChange={(e) => setWeeks(Number(e.target.value))}
          >
            {[4, 8, 12].map((n) => (
              <option key={n} value={n}>
                Últimas {n} semanas
              </option>
            ))}
          </select>
        </div>
        <small>
          {dateLabel(start)} – {dateLabel(end)} ·{" "}
          {simulated ? "Datos simulados" : "Formularios respondidos"}
        </small>
        {latest ? (
          <>
            <div className="legend">
              <div>
                <span style={{ color: "#7354bb" }}>
                  ● PHQ-9 <b>{latest.q ?? "Sin datos"}</b>
                </span>
                <small>/ 27</small>
              </div>
              {lastRoutine && (
                <div>
                  <span style={{ color: "#08796e" }}>
                    ● Regularidad de rutinas <b>{lastRoutine.regularity}%</b>
                  </span>
                  <small>{lastRoutine.label}</small>
                </div>
              )}
              {simulated && (
                <div>
                  <span style={{ color: "#08796e" }}>
                    ● Estabilidad interdiaria <b>{fmt(latest.is)}</b>
                  </span>
                  <small>/ 1</small>
                </div>
              )}
            </div>
            <small>Último registro · {latest.label}</small>
            <Chart {...series} regularity={!!lastRoutine} />
            {!simulated && (
              <p>
                {lastRoutine
                  ? "Regularidad autorreportada en los 7 días previos a cada respuesta."
                  : "Sin datos de rutinas en este período."}
              </p>
            )}
            <details>
              <summary>Ver valores y fuentes</summary>
              <p>
                {simulated
                  ? "PHQ-9 e IS simulados. Cada línea usa su propia escala."
                  : "Puntajes PHQ-9 de los formularios respondidos en el período. Horario de Uruguay."}
              </p>
              {lastRoutine && (
                <p>
                  Porcentaje de horarios mantenidos dentro de una hora del
                  horario habitual, sobre 28 ocasiones (4 rutinas × 7 días). Las
                  siestas y la actividad física se muestran aparte. Índice
                  descriptivo de Pulso sin validación clínica, distinto de la
                  estabilidad interdiaria por actigrafía.
                </p>
              )}
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Registro</th>
                      <th>PHQ-9</th>
                      {simulated && <th>IS</th>}
                      {lastRoutine && <th>Regularidad</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((d, i) => (
                      <tr key={i}>
                        <td>{d.label}</td>
                        <td>{d.q ?? "Sin datos"}</td>
                        {simulated && <td>{fmt(d.is)}</td>}
                        {lastRoutine && (
                          <td>
                            {d.routine ? d.regularity + "%" : "Sin datos"}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : (
          <p role="status">
            No hay mediciones de PHQ-9 en las últimas {weeks} semanas.
          </p>
        )}
      </section>
    </>
  );
}
function dateLabel(at) {
  return ymd(at).split("-").reverse().join("/");
}
function Chart({ data, start, end, simulated, regularity }) {
  const dual = simulated || regularity;
  const n = data.length,
    x = (at) => 48 + (702 * (at - start)) / (end - start),
    ref = useRef();
  useEffect(() => {
    ref.current.scrollLeft = ref.current.scrollWidth;
  }, [n, start]);
  return (
    <div className="scroll trajectory" ref={ref}>
      <svg
        style={{ minWidth: Math.max(560, n * 62) }}
        className="chart"
        viewBox={dual ? "0 0 800 250" : "0 0 800 140"}
        role="img"
        aria-label={
          simulated
            ? "PHQ-9 e IS simulados"
            : regularity
              ? "PHQ-9 y regularidad de rutinas en porcentaje por fecha"
              : "PHQ-9 por fecha de respuesta"
        }
      >
        {Array.from({ length: 7 }, (_, i) => {
          const at = start + ((end - start) * i) / 6;
          return (
            <text key={i} x={x(at)} y={dual ? 241 : 128} textAnchor="middle">
              {dateLabel(at).slice(0, 5)}
            </text>
          );
        })}
        {(simulated
          ? ["q", "is"]
          : regularity
            ? ["q", "regularity"]
            : ["q"]
        ).map((key, j) => {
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
                    {j ? (simulated ? v / 100 : v + "%") : v}
                  </text>
                </Fragment>
              ))}
              {data.map(({ label, at, [key]: v }, i) => {
                const prev = data[i - 1]?.[key];
                return (
                  <Fragment key={i}>
                    {v != null && (
                      <>
                        {prev != null && (
                          <path
                            d={
                              "M" +
                              x(data[i - 1].at) +
                              " " +
                              y(prev) +
                              " L" +
                              x(at) +
                              " " +
                              y(v)
                            }
                            stroke={color}
                            strokeWidth="3"
                          />
                        )}
                        <circle
                          cx={x(at)}
                          cy={y(v)}
                          r="4.5"
                          fill={simulated ? "white" : color}
                          stroke={color}
                          strokeWidth="3"
                        >
                          <title>
                            {label} · {j ? (simulated ? fmt(v) : v + "%") : v}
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
