import { ActionButton } from "../ActionButton";
import { useEffect, useState } from "react";
import { usePanel, Portrait } from "../panel/context";
import { pending, statusFor } from "../../domain/clinical.mjs";

import { dayName, today, hm } from "../../domain/calendar.mjs";
function PageControls({ result, setPage }) {
  if (!(result?.pages > 1)) return null;
  const { page } = result;
  return (
    <nav className="patientPages" aria-label="Páginas de pacientes">
      <button disabled={page === 1} onClick={() => setPage(page - 1)}>
        Anterior
      </button>
      <span aria-live="polite">
        {page} de {result.pages}
      </span>
      <button
        disabled={page === result.pages}
        onClick={() => setPage(page + 1)}
      >
        Siguiente
      </button>
    </nav>
  );
}

function usePatientPage(group) {
  const { api, demo, mode, query, cases } = usePanel();
  const review = mode === "review";
  const [{ page, result, attempt }, setState] = useState({
    page: 1,
    result: null,
    attempt: 0,
  });
  const setPage = (nextPage) =>
    setState((previous) => {
      const page =
        typeof nextPage === "function" ? nextPage(previous.page) : nextPage;
      return page === previous.page && !previous.result
        ? previous
        : { ...previous, page, result: null };
    });
  const retry = () =>
    setState((previous) => ({
      ...previous,
      result: null,
      attempt: previous.attempt + 1,
    }));
  const directory = JSON.stringify(
    cases.map((c) => [c.id, c.name, c.archived]),
  );
  const drafts =
    demo && group !== undefined
      ? JSON.stringify(
          cases
            .filter(
              (c) => c.draft || Object.values(c.buffers ?? {}).some(Boolean),
            )
            .map((c) => c.id),
        )
      : "";
  const pendingIds =
    review || (demo && group !== undefined)
      ? JSON.stringify(cases.filter(pending).map((c) => c.id))
      : "";
  useEffect(() => {
    let active = true;
    setState((previous) =>
      previous.result ? { ...previous, result: null } : previous,
    );
    const timer = setTimeout(
      async () => {
        try {
          const next = await api.patientPage({
            group,
            drafts: drafts ? JSON.parse(drafts) : undefined,
            query,
            page,
            review,
            pending: demo && pendingIds ? JSON.parse(pendingIds) : undefined,
          });
          if (active) {
            setState((previous) =>
              previous.page === next.page && previous.result === next
                ? previous
                : { ...previous, page: next.page, result: next },
            );
          }
        } catch {
          if (active)
            setState((previous) => ({
              ...previous,
              result: { error: true },
            }));
        }
      },
      query ? 180 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    api,
    query,
    page,
    review,
    demo,
    pendingIds,
    directory,
    attempt,
    group,
    drafts,
  ]);
  const rows =
    result?.ids?.map((id) => cases.find((c) => c.id === id)).filter(Boolean) ??
    [];
  return { rows, result, page, setPage, retry };
}
export function Sidebar({ choose }) {
  const { demo, mode, query, search, p, upcoming } = usePanel();
  const { rows, result, page, setPage, retry } = usePatientPage();
  return (
    <>
      <h2>{mode === "review" ? "Por revisar" : "Pacientes"}</h2>
      <p>{dayName(today(), true)}</p>
      <input
        aria-label="Nombre o código"
        placeholder="Nombre o código…"
        value={query}
        onChange={(e) => {
          setPage(1);
          search(e.target.value);
        }}
      />
      <div id="list" key={page} aria-busy={!result}>
        {!result ? (
          <span role="status">Cargando…</span>
        ) : result.error ? (
          <button onClick={retry}>Reintentar carga</button>
        ) : rows.length ? (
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
          <span role="status">Sin resultados</span>
        )}
      </div>
      <PageControls result={result} setPage={setPage} />
    </>
  );
}
function Card({ c }) {
  const { demo, upcoming, labelTime, go, archive } = usePanel();
  const next = !c.archived && upcoming(c)[0];
  const last = (c.recent ?? c.records)?.at(-1);
  const draft = c.draft || c.hasNoteDraft;
  const preview = c.notes?.[0]?.body || c.clinical?.next || c.plan;
  return (
    <section className="profile">
      <div className="patientIdentity">
        <Portrait c={c} />
        <div className="identity">
          {c.archived ? (
            <h3>{c.name || c.id}</h3>
          ) : (
            <button className="link" onClick={() => go(c)}>
              {c.name || c.id}
            </button>
          )}
          {c.name && <small>{c.id}</small>}
        </div>
        {c.archived ? (
          <span className="badge">Archivado</span>
        ) : demo ? (
          <span className={pending(c) ? "badge attention" : "badge"}>
            {statusFor(c)}
          </span>
        ) : draft ? (
          <span className="badge attention">Borrador en curso</span>
        ) : null}
      </div>
      {!c.archived && (
        <>
          <div className="patientSession">
            <div>
              <small>Próxima sesión</small>
              <b>{next ? labelTime(next.start) : "Sin agendar"}</b>
            </div>
            {demo && (
              <div>
                <small>PHQ-9</small>
                <b>
                  {last || !c.fresh ? (last?.total ?? c.q[11]) + "/27" : "—"}
                </b>
              </div>
            )}
          </div>
          {c.loaded ? (
            <div className="focus">
              <small>
                {c.notes.length ? "Última evolución" : "Para retomar"}
              </small>
              <p>{preview || "Sin anotaciones todavía."}</p>
            </div>
          ) : (
            <div className="focus">
              <small>Historia clínica</small>
              <p>
                {c.hasNotes
                  ? "Con evoluciones registradas"
                  : "Sin evoluciones registradas"}
              </p>
            </div>
          )}
        </>
      )}
      <div className="patientActions">
        {c.archived ? (
          <ActionButton onClick={() => archive(c)}>
            Reactivar ficha
          </ActionButton>
        ) : (
          <>
            <button className="link" onClick={() => go(c)}>
              Abrir ficha →
            </button>
            <button onClick={() => go(c, true)}>
              {draft ? "Continuar nota" : "＋ Nota"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
export function Directory() {
  const { demo, cases, onDay, open, query, search, compact, toggle } =
      usePanel(),
    [group, set] = useState(0);
  const date = today();
  const sessions = onDay(date).length;
  const { rows, result, setPage, retry } = usePatientPage(group);
  return (
    <div className="patientDirectory">
      <div className="directoryHeading">
        <div>
          <h1>Mis pacientes</h1>
          <small>
            {dayName(date, true)} · {sessions}{" "}
            {sessions === 1 ? "consulta hoy" : "consultas hoy"}
          </small>
        </div>
        <button className="primary" onClick={() => open("create")}>
          ＋ Nuevo paciente
        </button>
      </div>
      <div className="directoryTools">
        <div className="patientSearch">
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 20 20"
            stroke="currentColor"
            strokeWidth="1.8"
            fill="none"
          >
            <circle cx="8" cy="8" r="6" />
            <path d="m13 13 5 5" />
          </svg>
          <input
            id="lookup"
            type="search"
            aria-label="Buscar paciente"
            placeholder="Buscar por nombre o código"
            value={query}
            onChange={(e) => {
              setPage(1);
              search(e.target.value);
            }}
          />
        </div>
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
                onClick={() => {
                  setPage(1);
                  set(i);
                }}
              >
                {label}{" "}
                <span id={"count" + i}>{result?.counts?.[i] ?? "…"}</span>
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
      <PageControls result={result} setPage={setPage} />
      <div aria-busy={!result} id="cards" className={compact ? "compact" : ""}>
        {!result ? (
          <span role="status">Cargando pacientes…</span>
        ) : result.error ? (
          <button onClick={() => retry((n) => n + 1)}>Reintentar carga</button>
        ) : !cases.length ? (
          <section className="emptyPatients">
            <h2 role="status">Todavía no hay pacientes</h2>
            <p>Elegí «Nuevo paciente» para crear la primera ficha.</p>
          </section>
        ) : rows.length ? (
          rows.map((c) => <Card key={c.id} c={c} />)
        ) : (
          <section className="emptyPatients">
            <h2 role="status">Sin coincidencias</h2>
            <p>Probá con otro nombre, código o filtro.</p>
            <button
              className="link"
              onClick={() => {
                setPage(1);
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
    </div>
  );
}
