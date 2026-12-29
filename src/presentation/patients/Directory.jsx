import { ActionButton } from "../ActionButton";
import { useState } from "react";
import { usePanel, Portrait } from "../panel/context";
import { pending, statusFor } from "../../domain/clinical.mjs";
import { matchesPatient } from "../../domain/patient.mjs";
import { dayName, today, hm } from "../../domain/calendar.mjs";
export function Sidebar({ choose }) {
  const { demo, mode, query, search, cases, p, upcoming } = usePanel();
  const rows = cases.filter(
    (c) =>
      !c.archived &&
      (mode !== "review" || pending(c)) &&
      matchesPatient(c, query),
  );
  return (
    <>
      <h2>{mode === "review" ? "Por revisar" : "Pacientes"}</h2>
      <p>{dayName(today(), true)}</p>
      <input
        aria-label="Nombre o código"
        placeholder="Nombre o código…"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div id="list">
        {rows.length ? (
          rows.map((c) => (
            <button
              key={c.id}
              className={"patient " + (p === c ? "chosen" : "")}
              onClick={() => choose(c)}
            >
              <time>{upcoming(c)[0] ? hm(upcoming(c)[0].start) : "—"}</time>
              <div>
                {c.name || c.id}
                <small>{demo ? statusFor(c) : c.id}</small>
              </div>
              {pending(c) && <i className="dot" />}
            </button>
          ))
        ) : (
          <p>Sin resultados</p>
        )}
      </div>
    </>
  );
}
function Card({ c }) {
  const { demo, nextLabel, go, archive } = usePanel(),
    last = c.records?.at(-1);
  if (c.archived)
    return (
      <section className="profile">
        <h3>{c.name || c.id}</h3>
        <p>{c.id} · Archivado</p>
        <ActionButton onClick={() => archive(c)}>Reactivar ficha</ActionButton>
      </section>
    );
  return (
    <section className="profile">
      <div className="row">
        <Portrait c={c} />
        <div className="identity">
          <button className="link" onClick={() => go(c)}>
            {c.name || c.id}
          </button>
          <small>
            {c.id} · {nextLabel(c)}
          </small>
        </div>
      </div>
      {demo && (
        <div className="row">
          <span className={"badge " + (pending(c) ? "attention" : "")}>
            {statusFor(c)}
          </span>
          <small>
            PHQ-9 · {last || !c.fresh ? (last?.total ?? c.q[11]) + "/27" : "—"}
          </small>
        </div>
      )}
      <div className="focus">
        <small>{c.notes.length ? "Última evolución" : "Para retomar"}</small>
        <p>{c.notes[0]?.body || c.clinical?.next || c.plan}</p>
      </div>
      <div className="row">
        <button className="link" onClick={() => go(c)}>
          Abrir ficha →
        </button>
        <button onClick={() => go(c, true)}>
          {c.draft ? "Continuar nota" : "＋ Nota"}
        </button>
      </div>
    </section>
  );
}
export function Directory() {
  const { demo, cases, onDay, open, query, search, compact, toggle } =
      usePanel(),
    [group, set] = useState(0);
  const matching = cases.filter((c) => matchesPatient(c, query)),
    found = matching.filter((c) => !c.archived),
    rows = [
      found,
      found.filter(pending),
      found.filter(
        (c) => c.draft || Object.values(c.buffers ?? {}).some(Boolean),
      ),
      matching.filter((c) => c.archived),
    ];
  return (
    <>
      <div className="row">
        <div>
          <h1>Mis pacientes</h1>
          <p>
            {dayName(today(), true)} · {onDay(today()).length} consultas hoy
            {demo && " · " + cases.filter(pending).length + " por revisar"}
          </p>
        </div>
        <input
          id="lookup"
          type="search"
          aria-label="Buscar paciente"
          placeholder="Buscar por nombre o código"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button className="primary" onClick={() => open("create")}>
          ＋ Nuevo paciente
        </button>
      </div>
      <div className="directoryTools">
        <div
          className="row"
          id="filters"
          role="group"
          aria-label="Filtrar pacientes"
        >
          {[
            demo ? "Todos" : "Activos",
            "Por revisar",
            "Con borrador",
            ...(demo ? [] : ["Archivados"]),
          ].map((label, i) =>
            !demo && i === 1 ? null : (
              <button
                key={i}
                id={"filter" + i}
                aria-pressed={group === i}
                onClick={() => set(i)}
              >
                {label} <span id={"count" + i}>{rows[i].length}</span>
              </button>
            ),
          )}
        </div>
        <div className="views" role="group" aria-label="Vista de pacientes">
          <button
            id="tilesView"
            aria-pressed={!compact}
            onClick={() => toggle(false)}
          >
            <svg aria-hidden="true" width="16" height="16" fill="currentColor">
              <path d="M1 1h6v6H1zm8 0h6v6H9zM1 9h6v6H1zm8 0h6v6H9z" />
            </svg>
            Tarjetas
          </button>
          <button
            id="listView"
            aria-pressed={compact}
            onClick={() => toggle(true)}
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M1 3h2m2 0h10M1 8h2m2 0h10M1 13h2m2 0h10" />
            </svg>
            Lista
          </button>
        </div>
      </div>
      <div id="cards" className={compact ? "compact" : ""}>
        {!cases.length ? (
          <section className="emptyPatients">
            <h2 role="status">Todavía no hay pacientes</h2>
            <p>Elegí «Nuevo paciente» para crear la primera ficha.</p>
          </section>
        ) : rows[group].length ? (
          rows[group].map((c) => <Card key={c.id} c={c} />)
        ) : (
          <section className="emptyPatients">
            <h2 role="status">Sin coincidencias</h2>
            <p>Probá con otro nombre, código o filtro.</p>
            <button
              className="link"
              onClick={() => {
                set(0);
                search("");
                document.getElementById("lookup").focus();
              }}
            >
              Ver todos los pacientes
            </button>
          </section>
        )}
      </div>
    </>
  );
}
