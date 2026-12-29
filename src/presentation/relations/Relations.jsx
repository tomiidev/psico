import { useRef, useState } from "react";
import { usePanel } from "../panel/context";
import {
  shortDay,
  chronology,
  comparePatterns,
  samplePeriods,
  sequences,
} from "../../domain/relations.mjs";
import { Network } from "./Network";
export function Relations() {
  const { demo, p, open } = usePanel(),
    [view, set] = useState("map"),
    rows = sequences(p);
  return (
    <section className="relations">
      {view === "map" ? (
        <>
          <div className="row mapHeading">
            <h2>Mapa de relaciones</h2>
            <button className="link primary" onClick={() => open("note")}>
              {p.draft ? "Continuar borrador" : "＋ Registrar secuencia"}
            </button>
          </div>
          {rows.length ? (
            <Period rows={rows}>
              <div className="tools compareTools">
                <button onClick={() => set("compare")}>
                  Comparar períodos
                </button>
                {demo && (
                  <button onClick={() => set("demo")}>
                    Ver ejemplo ficticio
                  </button>
                )}
              </div>
            </Period>
          ) : (
            <div className="blankMap">
              <h3>Tu primera secuencia</h3>
              <div className="miniPath">
                <b>Qué ocurrió primero</b> → <b>Qué pasó después</b>
              </div>
              <p>
                Escribí una nota, elegí «Revisar evolución» y abrí «Agregar
                secuencia al mapa».
              </p>
              {demo && (
                <button onClick={() => set("demo")}>
                  Ver ejemplo ficticio
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <Comparison
          demo={view === "demo"}
          rows={view === "demo" ? samplePeriods() : rows}
          back={() => set("map")}
        />
      )}
    </section>
  );
}
function Period({ rows, children }) {
  const [period, set] = useState("all"),
    [start, from] = useState(""),
    [end, to] = useState("");
  const days = new Set([...new Set(rows.map((n) => n.day))].slice(0, +period));
  const visible = rows.filter(
    (n) =>
      period === "all" ||
      (period === "custom"
        ? (!start || n.day >= start) && (!end || n.day <= end)
        : days.has(n.day)),
  );
  return (
    <>
      <div className="mapControls">
        <div className="periodTools">
          <label>
            Período{" "}
            <select
              id="period"
              value={period}
              onChange={(e) => set(e.target.value)}
            >
              <option value="all">Todo el historial</option>
              <option value="5">Últimas 5 fechas</option>
              <option value="10">Últimas 10 fechas</option>
              <option value="custom">Rango de fechas</option>
            </select>
          </label>
          <div id="bounds" hidden={period !== "custom"}>
            <label>
              Desde
              <input
                type="date"
                id="mapFrom"
                onChange={(e) => from(e.target.value)}
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                id="mapTo"
                onChange={(e) => to(e.target.value)}
              />
            </label>
          </div>
        </div>
        {children}
      </div>
      <div id="mapBody">
        {visible.length ? (
          <Analysis key={period + start + end} rows={visible} />
        ) : (
          <div className="blankMap" role="status">
            {start > end && end
              ? "La fecha inicial debe ser anterior o igual a la final."
              : "No hay secuencias en este período."}
            <button className="link" onClick={() => set("all")}>
              Ver todo el historial
            </button>
          </div>
        )}
      </div>
    </>
  );
}
function Comparison({ rows, demo, back }) {
  const { p } = usePanel(),
    days = [...new Set(rows.map((n) => n.day))].reverse(),
    mid = Math.ceil(days.length / 2);
  const [range, set] = useState([
      days[0],
      days[mid - 1],
      days[mid] || "",
      days.length > 1 ? days.at(-1) : "",
    ]),
    [single, toggle] = useState(false);
  const [a, z, b, y] = range,
    visible = rows.filter(
      ({ day }) => (day >= a && day <= z) || (day >= b && day <= y),
    );
  const { counts } = comparePatterns(visible, b, false);
  const warning = range.some((v) => !v)
    ? "Completá los dos intervalos. Se necesitan al menos dos fechas con secuencias."
    : a > z || b > y || z >= b
      ? "Revisá las fechas. A debe terminar antes de que empiece B y cada intervalo debe estar en orden."
      : counts.includes(0)
        ? "Faltan secuencias en " +
          (!counts[0] && !counts[1]
            ? "ambos períodos"
            : counts[0]
              ? "B"
              : "A") +
          ". Ajustá las fechas para poder comparar."
        : "";
  return (
    <>
      <div className="row mapHeading">
        <h2>Comparar períodos</h2>
        <button className="link" onClick={back}>
          ← Volver al mapa
        </button>
      </div>
      {demo ? (
        <p className="demoFlag">
          Caso ficticio · 8 sesiones de ejemplo, independientes de la ficha
          abierta.
        </p>
      ) : (
        <p>{p.name} · Se usa la fecha de carga si falta la de sesión.</p>
      )}
      <div className="ranges">
        {["A · Anterior", "B · Posterior"].map((label, i) => (
          <fieldset key={i}>
            <legend>{label}</legend>
            {["Desde", "Hasta"].map((name, j) => (
              <label key={j}>
                {name}
                <input
                  type="date"
                  id={(i ? "b" : "a") + (j ? "End" : "Start")}
                  value={range[i * 2 + j]}
                  onChange={(e) =>
                    set(
                      range.map((v, k) =>
                        k === i * 2 + j ? e.target.value : v,
                      ),
                    )
                  }
                />
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div className="periodTools">
        <label>
          Comparar{" "}
          <select
            id="patternType"
            onChange={(e) => toggle(e.target.value === "single")}
          >
            <option value="pair">Relaciones consecutivas</option>
            <option value="single">Eventos individuales</option>
          </select>
        </label>
      </div>
      <div id="comparison" data-demo={demo}>
        {warning ? (
          <p className="notice" role="status">
            {warning}
          </p>
        ) : (
          <Analysis
            key={range.join() + single}
            rows={visible}
            split={b}
            single={single}
          />
        )}
      </div>
    </>
  );
}
function Chronology({ rows, trace }) {
  const { days, recurrent } = chronology(rows);
  return (
    <div className="chronology">
      <h3>Eventos recurrentes · {recurrent.length}</h3>
      {recurrent.length > 0 && (
        <small>
          Seleccioná un evento o una fecha para ver sus notas. Cada punto marca
          una fecha con menciones.
        </small>
      )}
      {recurrent.length > 0 && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Fechas con secuencia</th>
                {days.map((day) => (
                  <th key={day} scope="col">
                    <button
                      {...trace(
                        day,
                        rows.flatMap((n, i) => (n.day === day ? [i] : [])),
                      )}
                    >
                      {shortDay(day)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recurrent.map((e, i) => (
                <tr key={i}>
                  <th scope="row">
                    <button {...trace("r" + i, e.ids)}>
                      {e.label}{" "}
                      <span>
                        {e.days.size}/{days.length}
                      </span>
                    </button>
                  </th>
                  {days.map((day) =>
                    e.days.has(day) ? (
                      <td key={day}>
                        <span aria-label="Registrado" role="img">
                          ●
                        </span>
                      </td>
                    ) : (
                      <td key={day} aria-label="Sin registro">
                        –
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!recurrent.length && (
        <p>
          Cuando un evento aparezca en dos fechas distintas, vas a ver su
          recorrido acá.
        </p>
      )}
      {recurrent.length > 0 && (
        <small>
          Se agrupan textos iguales sin distinguir mayúsculas ni espacios extra.
          Si falta la fecha de sesión, se usa la de carga.
        </small>
      )}
    </div>
  );
}
function Analysis({ rows, split, single }) {
  const [selection, select] = useState(null);
  const sources = useRef(null);
  function showNotes() {
    const section = sources.current;
    for (const note of section.querySelectorAll("details:not([hidden])")) {
      note.open = true;
    }
    const heading = section.querySelector("h3");
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "start" });
  }
  function trace(key, ids, name = "", linked) {
    const active = selection?.key === key,
      related = linked ?? [...ids].some((id) => selection?.ids.has(id));
    return {
      className: "trace " + name + (selection && !related ? " dimmed" : ""),
      "data-rows": [...ids].join(","),
      "aria-pressed": active,
      onClick: () => select(active ? null : { key, ids: new Set(ids) }),
    };
  }
  const { groups, counts } = comparePatterns(
    rows,
    split || "9999-12-31",
    false,
  );
  const network = (
    <Network
      groups={split ? groups : [groups.flat()]}
      counts={split ? counts : [counts[0]]}
      selected={selection?.key}
      onShowNotes={showNotes}
      trace={trace}
    />
  );
  return (
    <>
      {split ? (
        <>
          {single && (
            <div className="patternGrid">
              {comparePatterns(rows, split, true).groups.map((items, i) => (
                <div key={i} className="patternGroup">
                  <h3>
                    {["Aparecen en B", "Se mantienen", "Sin registro en B"][i]}{" "}
                    · {items.length}
                  </h3>
                  {items.length ? (
                    items.map((item, j) => (
                      <button
                        key={j}
                        {...trace("p" + i + "-" + j, item.ids, "pattern")}
                      >
                        <b>{item.labels.join(" → ")}</b>
                        <span>
                          A · {item.a} de {counts[0]} fechas → B · {item.b} de{" "}
                          {counts[1]} fechas
                        </span>
                      </button>
                    ))
                  ) : (
                    <small>Sin coincidencias</small>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="connectionMap">
            <h3>Red de eventos</h3>
            <div className="changeLegend">
              {groups.map((g, i) => (
                <span key={i} className={"change" + i}>
                  {["Aparece en B", "Se mantiene", "Sin registro en B"][i]} ·{" "}
                  {g.length}
                </span>
              ))}
            </div>
            {network}
          </div>
          <small>
            Las flechas indican orden temporal. La falta de menciones no
            confirma que el evento haya cesado.
          </small>
        </>
      ) : (
        <>
          {network}
          <Chronology rows={rows} trace={trace} />
        </>
      )}
      <div ref={sources} key={selection?.key ?? "all"}>
        <div className="row sourceHeading">
          <h3 id="sourceCount" tabIndex={-1} aria-live="polite">
            Notas de origen · {selection?.ids.size ?? rows.length}
          </h3>
          <button
            id="resetMap"
            className="link"
            hidden={!selection}
            onClick={() => select(null)}
          >
            Ver todo el mapa
          </button>
        </div>
        {rows.map((n, i) => (
          <details
            key={i}
            className="source"
            hidden={!!selection && !selection.ids.has(i)}
          >
            <summary>
              <small>
                {split && (n.day < split ? "A · " : "B · ")}
                {n.sample
                  ? "Ejemplo"
                  : n.sessionDay
                    ? "Sesión"
                    : "Carga"} · {shortDay(n.day)}
              </small>{" "}
              <span>{n.path.join(" → ")}</span>
            </summary>
            <p className="entry">{n.body}</p>
          </details>
        ))}
      </div>
    </>
  );
}
