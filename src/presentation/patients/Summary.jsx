import { ActionButton } from "../ActionButton";
import { Fragment, useRef, useEffect, useState } from "react";
import { trajectory, change, pending, fmt } from "../../domain/clinical.mjs";
import { ymd, MIN } from "../../domain/calendar.mjs";
import { usePanel } from "../panel/context";
import { Widget } from "../tracking/Tracking";
export function Summary() {
  const { p, review, weeks, setWeeks, dates, demo, calendar } = usePanel(),
    series = trajectory(p, weeks, demo ? dates : []),
    { data, simulated, start, end } = series,
    latest = data.at(-1),
    lastRoutine = data.findLast((d) => d.regularity != null);
  return (
    <>
      <AttendanceSummary patientId={p.id} rows={calendar.rows} />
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
        <div className="trajectoryHeading">
          <div>
            <h2>Trayectoria longitudinal</h2>
            <small>
              {dateLabel(start)} – {dateLabel(end)}
            </small>
          </div>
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
        {latest ? (
          <>
            <div className="trajectorySource">
              <span>
                {simulated ? "Datos simulados" : "Formularios respondidos"}
              </span>
              <span>
                {data.length} {data.length === 1 ? "registro" : "registros"}
              </span>
            </div>
            <div className="legend">
              <Metric
                title="PHQ-9"
                value={latest.q ?? "Sin datos"}
                scale={latest.q != null && "/ 27"}
                date={latest.label}
              />
              {lastRoutine && (
                <Metric
                  title="Regularidad de rutinas"
                  value={lastRoutine.regularity + "%"}
                  date={lastRoutine.label}
                />
              )}
              {simulated && (
                <Metric
                  title="Estabilidad interdiaria"
                  value={fmt(latest.is)}
                  scale={latest.is != null && "/ 1"}
                  date={latest.label}
                />
              )}
            </div>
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

function AttendanceSummary({ patientId, rows }) {
  const pastSessions = rows.filter(
    (row) =>
      row.id === patientId && row.start + row.minutes * MIN <= Date.now(),
  );
  const attended = pastSessions.filter(
    (row) => row.attendance === "attended",
  ).length;
  const noShow = pastSessions.filter(
    (row) => row.attendance === "no_show",
  ).length;
  const unrecorded = pastSessions.length - attended - noShow;
  const recorded = attended + noShow;
  const rate = recorded ? Math.round((attended / recorded) * 100) : null;

  return (
    <section className="attendanceSummary" aria-labelledby="attendance-title">
      <div className="attendanceSummaryHeading">
        <div>
          <h2 id="attendance-title">Asistencia</h2>
          <p>
            {pastSessions.length}{" "}
            {pastSessions.length === 1 ? "sesión pasada" : "sesiones pasadas"}
          </p>
        </div>
        {rate != null && (
          <div className="attendanceRate">
            <strong>{rate}%</strong>
            <small>de las registradas</small>
          </div>
        )}
      </div>
      {pastSessions.length ? (
        <>
          <div className="attendanceStats">
            <AttendanceStat label="Asistió" value={attended} tone="attended" />
            <AttendanceStat label="No asistió" value={noShow} tone="noShow" />
            <AttendanceStat
              label="Sin registrar"
              value={unrecorded}
              tone="unrecorded"
            />
          </div>
          {rate != null && (
            <div
              className="attendanceRateTrack"
              role="img"
              aria-label={`${rate}% de asistencia entre ${recorded} sesiones con registro`}
            >
              <span style={{ width: `${rate}%` }} />
            </div>
          )}
        </>
      ) : (
        <p className="attendanceSummaryEmpty">
          Todavía no hay sesiones pasadas en la agenda.
        </p>
      )}
    </section>
  );
}

function AttendanceStat({ label, value, tone }) {
  return (
    <div className={`attendanceStat ${tone}`}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function dateLabel(at) {
  return ymd(at).split("-").reverse().join("/");
}

function Metric({ title, value, scale, date }) {
  return (
    <div className="trajectoryMetric">
      <span>{title}</span>
      <small>{date}</small>
      <div>
        <b>{value}</b> {scale && <small>{scale}</small>}
      </div>
    </div>
  );
}

function Chart({ data, start, end, simulated, regularity }) {
  const ref = useRef(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const keys = simulated
    ? ["q", "is"]
    : regularity
      ? ["q", "regularity"]
      : ["q"];
  const x = (at) => 46 + ((width - 70) * (at - start)) / (end - start);
  const ticks = Math.max(2, Math.min(6, Math.floor((width - 70) / 70)));
  const height = keys.length * 144 + 24;
  return (
    <div ref={ref} className="trajectory">
      <svg
        width="100%"
        height={height}
        className="chart"
        role="img"
        aria-label={
          simulated
            ? "PHQ-9 e IS simulados"
            : regularity
              ? "PHQ-9 y regularidad de rutinas en porcentaje por fecha"
              : "PHQ-9 por fecha de respuesta"
        }
      >
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const at = start + ((end - start) * i) / ticks;
          return (
            <text key={i} x={x(at)} y={height - 7} textAnchor="middle">
              {dateLabel(at).slice(0, 5)}
            </text>
          );
        })}
        {keys.map((key, j) => {
          const top = 38 + j * 144,
            max = j ? 100 : 27,
            y = (v) => top + 90 * (1 - v / max);
          const color = j ? "#08796e" : "#7050b5";
          const format = (v) => (j ? (simulated ? fmt(v) : v + "%") : v);
          return (
            <g key={key}>
              <text x="0" y={top - 21} style={{ fill: color, fontWeight: 650 }}>
                {j
                  ? simulated
                    ? "Estabilidad interdiaria"
                    : "Regularidad de rutinas"
                  : "PHQ-9"}
              </text>
              {[0, j ? 50 : 15, max].map((v) => (
                <Fragment key={v}>
                  <path
                    d={"M46 " + y(v) + "H" + (width - 24)}
                    stroke="#dfe6eb"
                    strokeDasharray={v ? "4 4" : undefined}
                  />
                  <text x="38" y={y(v) + 4} textAnchor="end">
                    {j ? (simulated ? v / 100 : v + "%") : v}
                  </text>
                </Fragment>
              ))}
              {data.map((d, i) => {
                const prev = data[i - 1];
                if (d[key] == null || prev?.[key] == null) return null;
                return (
                  <line
                    key={i}
                    x1={x(prev.at)}
                    y1={y(prev[key])}
                    x2={x(d.at)}
                    y2={y(d[key])}
                    stroke={color}
                    strokeWidth="2.5"
                  />
                );
              })}
              {data.map(
                (d, i) =>
                  d[key] != null && (
                    <circle
                      key={i}
                      cx={x(d.at)}
                      cy={y(d[key])}
                      r="4"
                      fill={simulated ? "white" : color}
                      stroke={simulated ? color : "white"}
                      strokeWidth="2"
                    >
                      <title>
                        {d.label} · {format(d[key])}
                      </title>
                    </circle>
                  ),
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
