import { useState, useEffect, useRef } from "react";
import { Context, Modal } from "./context";
import { mergeResults } from "../../application/consultation.mjs";
import { schedule, today } from "../../domain/calendar.mjs";
import { pending } from "../../domain/clinical.mjs";
import { Directory, Sidebar } from "../patients/Directory";
import { Sheet, PatientForm } from "../patients/Sheet";
import { Editor } from "../patients/Notes";
import { Calendar, Booking } from "../agenda/Calendar";
import { Tracking, Configuration, Invitation } from "../tracking/Tracking";

const dialogs = {
  create: PatientForm,
  note: Editor,
  booking: Booking,
  configure: Configuration,
  invite: Invitation,
};
export function Panel({ api, dates, demo, cloud = false }) {
  const followup = demo || cloud;
  const [cases, patients] = useState([]),
    [calendar, setCalendar] = useState({ version: 0, rows: [] }),
    [tracking, setTracking] = useState({ plans: [], history: [] }),
    [trackingError, offline] = useState(false);
  const [mode, setMode] = useState("patients"),
    [id, select] = useState(null),
    [tab, navigate] = useState(0),
    [query, search] = useState(""),
    [day, setDay] = useState(null),
    [weeks, setWeeks] = useState(8);
  const [compact, toggle] = useState(false),
    [filter, setFilter] = useState("Todos"),
    [modal, setModal] = useState(null),
    [toast, notify] = useState(null),
    [sync, status] = useState("Conectando…"),
    [ready, loaded] = useState("loading");
  const [expires, setExpires] = useState(0);
  const [ending, setEnding] = useState(false);
  const expired = useRef(false);
  const dirty = cases.some((c) =>
    Object.values(c.draftStatus ?? {}).some(
      (s) => s && s !== "Borrador guardado",
    ),
  );
  useEffect(() => {
    if (demo) return;
    function session(event) {
      setExpires(event.detail);
    }
    function expire() {
      expired.current = true;
    }
    function protect(event) {
      if (
        !expired.current &&
        (dirty || document.querySelector('dialog input[name="name"]')?.value)
      ) {
        event.preventDefault();
        event.returnValue = true;
      }
    }
    window.addEventListener("pulso-session", session);
    window.addEventListener("pulso-expired", expire);
    window.addEventListener("beforeunload", protect);
    return () => {
      window.removeEventListener("pulso-session", session);
      window.removeEventListener("pulso-expired", expire);
      window.removeEventListener("beforeunload", protect);
    };
  }, [demo, dirty]);
  useEffect(() => {
    if (!expires) return;
    setEnding(false);
    const remaining = expires - Date.now();
    const warning = setTimeout(
      () => setEnding(true),
      Math.max(0, remaining - 300000),
    );
    const lock = setTimeout(
      () => {
        expired.current = true;
        window.location.replace("/login");
      },
      Math.max(0, remaining),
    );
    return () => {
      clearTimeout(warning);
      clearTimeout(lock);
    };
  }, [expires]);
  const reminder = ending && (
    <p className="sessionWarning" role="alert">
      La sesión vence a las {new Date(expires).toLocaleTimeString("es-UY")}.
      Guardá los cambios para no perderlos.
    </p>
  );
  useEffect(() => {
    if (demo) return;
    function restore(event) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [demo]);
  const timer = useRef(),
    [attempt, retry] = useState(0),
    [refresh, syncNow] = useState(0);
  function flash(text, undo) {
    clearTimeout(timer.current);
    notify({ text, undo });
    timer.current = setTimeout(() => notify(null), undo ? 12000 : 4500);
  }
  function update(id, fields) {
    patients((list) =>
      list.map((c) =>
        c.id === id
          ? { ...c, ...(typeof fields === "function" ? fields(c) : fields) }
          : c,
      ),
    );
  }
  function open(type, props = {}) {
    setModal({ type, ...props });
  }
  function close() {
    setModal(null);
  }
  function go(c, note = false) {
    if (c.archived)
      return flash("Reactivá la ficha desde Pacientes → Archivados.");
    select(c.id);
    setMode("sheet");
    search("");
    navigate(0);
    if (note) open("note");
  }
  function switchMode(next) {
    setMode(next);
    search("");
    navigate(0);
    if (next === "calendar") setDay(today());
    if (next === "review")
      select(cases.find((c) => !c.archived && pending(c))?.id);
  }
  async function review() {
    if (cloud) {
      const keys = p.records.map((r) => r.key);
      try {
        await api.review(id, keys);
      } catch {
        flash("No se pudo guardar la revisión.");
        return;
      }
      update(id, (c) => ({
        seen: c.records.every((r) => keys.includes(r.key)),
      }));
    } else update(id, { seen: true });
    if (mode === "review") {
      select(cases.find((c) => c.id !== id && !c.archived && pending(c))?.id);
      search("");
      navigate(0);
    }
  }
  function acceptCalendar(next) {
    setCalendar((prev) => (next.version >= prev.version ? next : prev));
  }
  useEffect(() => {
    let active = true;
    api
      .load()
      .then((data) => {
        if (active) {
          patients(data.cases);
          acceptCalendar(data.calendar);
          loaded("ready");
        }
      })
      .catch(() => {
        if (active) loaded("error");
      });
    return () => {
      active = false;
      clearTimeout(timer.current);
    };
  }, [api, attempt]);
  useEffect(() => {
    if (ready !== "ready") return;
    let active = true,
      timeout;
    async function poll() {
      try {
        if (followup) {
          const results = await api.results();
          if (!active) return;
          patients((list) => mergeResults(list, results));
        }
        if (!demo || mode === "calendar" || mode === "patients" || tab === 0) {
          const next = await api.agenda();
          if (active) acceptCalendar(next);
        }
        if (active) status("Conectado · Actualización automática");
      } catch {
        if (active) status("Sin conexión · Reintentando…");
      }
      if (active && followup && (mode === "tracking" || tab === 3)) {
        try {
          const data = await api.tracking();
          if (active) {
            setTracking(data);
            offline(false);
          }
        } catch {
          if (active) offline(true);
        }
      }
      if (active) timeout = setTimeout(poll, cloud ? 15000 : 1500);
    }
    poll();
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [ready, mode, tab, api, refresh, demo, followup, cloud]);
  const p = cases.find((c) => c.id === id),
    Dialog = dialogs[modal?.type];
  const value = {
    saveDraft(id, kind, fields) {
      api.draft(id, kind, fields, (text) =>
        update(id, (c) => ({
          draftStatus: { ...c.draftStatus, [kind]: text },
        })),
      );
    },
    async archive(c) {
      if (
        !c.archived &&
        !window.confirm(
          "¿Archivar la ficha de " +
            c.name +
            "? Podés reactivarla desde Pacientes.",
        )
      )
        return;
      try {
        const { archived } = await api.profile(
          c.archived ? "reactivate" : "archive",
          c.id,
          {},
        );
        update(c.id, { archived });
        if (archived) {
          select(null);
          switchMode("patients");
        }
        flash(archived ? "Ficha archivada" : "Ficha reactivada");
      } catch (error) {
        flash(
          error.status === 422
            ? "Hay sesiones en curso o futuras. Resolvelas antes de archivar."
            : "No se pudo cambiar el estado de la ficha.",
        );
      }
    },
    cases,
    p,
    mode,
    api,
    dates,
    demo,
    cloud,
    followup,
    tab,
    navigate,
    query,
    search,
    day,
    setDay,
    weeks,
    setWeeks,
    compact,
    toggle,
    filter,
    setFilter,
    go,
    review,
    calendar,
    acceptCalendar,
    ...schedule(calendar, cases),
    tracking,
    trackingError,
    sync,
    refresh: () => syncNow((n) => n + 1),
    open,
    close,
    update,
    flash,
    add: (c) => patients((list) => [...list, c]),
  };
  return (
    <Context.Provider value={value}>
      <header>
        <strong>
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <rect width="34" height="34" fill="#08776e" />
            <path
              d="M5 18h6l4-10 4 18 4-12 2 4h4"
              stroke="white"
              fill="none"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </svg>
          Pulso
        </strong>
        <div id="menu">
          {[
            ["patients", "Pacientes"],
            ["calendar", "Agenda"],
            ...(followup
              ? [
                  [
                    "review",
                    "Por revisar · " +
                      cases.filter((c) => !c.archived && pending(c)).length,
                  ],
                  ["tracking", "Seguimientos"],
                ]
              : []),
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => switchMode(key)}
              className={
                (mode === "sheet" ? "patients" : mode) === key ? "chosen" : ""
              }
            >
              {label}
            </button>
          ))}
        </div>
        <small>
          {demo ? "Demo · Datos ficticios" : "Pruebas · Solo datos ficticios"}
        </small>
        {demo && <b className="avatar">ML</b>}
        <form method="post" action="/logout">
          <button type="submit">Cerrar sesión</button>
        </form>
      </header>
      {!Dialog && reminder}
      <div className="shell">
        <aside id="agenda" hidden={!["review", "sheet"].includes(mode)}>
          {["review", "sheet"].includes(mode) && (
            <Sidebar
              choose={(c) => {
                select(c.id);
                navigate(0);
              }}
            />
          )}
        </aside>
        <main id="detail">
          {ready === "loading" ? (
            "Cargando…"
          ) : ready === "error" ? (
            <section>
              No pudimos cargar las fichas.{" "}
              <button onClick={() => retry((n) => n + 1)}>Reintentar</button>
            </section>
          ) : mode === "patients" ? (
            <Directory />
          ) : mode === "calendar" ? (
            <Calendar />
          ) : mode === "tracking" ? (
            <Tracking />
          ) : p ? (
            <Sheet key={id} />
          ) : (
            <section>Sin cambios pendientes.</section>
          )}
        </main>
      </div>
      <footer>
        Apoyo descriptivo. No emite diagnósticos ni sustituye el criterio
        profesional. Sin vigilancia de urgencias.
        {demo && " Demo · Respuestas guardadas en el servidor local."}
      </footer>
      {Dialog && (
        <Modal key={modal.type}>
          {reminder}
          <Dialog {...modal} />
        </Modal>
      )}
      {toast && (
        <div className="toast tools" role="status">
          {toast.text}
          {toast.undo && (
            <button
              onClick={() => {
                notify(null);
                toast.undo();
              }}
            >
              Deshacer
            </button>
          )}
        </div>
      )}
    </Context.Provider>
  );
}
