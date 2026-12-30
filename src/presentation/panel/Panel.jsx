import { Header } from "./Header";
import { Notifications, toast } from "../Notifications";
import { useState, useEffect } from "react";
import { Context, Modal, TrackingProvider, usePanelTracking } from "./context";
import { usePanelPolling } from "./usePanelPolling";
import { usePanelSession, draftMessages } from "./usePanelSession";
import { schedule, today } from "../../domain/calendar.mjs";
import { pending } from "../../domain/clinical.mjs";
import { Directory, Sidebar } from "../patients/Directory";
import { Sheet, PatientForm, ArchiveConfirmation } from "../patients/Sheet";
import { Editor } from "../patients/Notes";
import { Calendar, Booking } from "../agenda/Calendar";
import { Tracking, Configuration, Invitation } from "../tracking/Tracking";
import { ProgramAssignment, Programs } from "../programs/Programs";
import { ProfessionalProfile } from "./ProfessionalProfile";

const dialogs = {
  archive: ArchiveConfirmation,
  create: PatientForm,
  note: Editor,
  booking: Booking,
  configure: Configuration,
  invite: Invitation,
  programAssign: ProgramAssignment,
};
function PanelPoller(props) {
  const { setTracking, setTrackingError } = usePanelTracking();
  usePanelPolling({
    ...props,
    setTracking,
    offline: setTrackingError,
  });
  return null;
}

export function Panel({ api, dates, demo, cloud = false }) {
  const followup = demo || cloud;
  const [cases, patients] = useState([]),
    [calendar, setCalendar] = useState({ version: 0, rows: [] });
  const [mode, setMode] = useState("patients"),
    [id, select] = useState(null),
    [tab, navigate] = useState(0),
    [query, search] = useState(""),
    [day, setDay] = useState(null),
    [weeks, setWeeks] = useState(8);
  const [compact, toggle] = useState(false),
    [filter, setFilter] = useState("Todos"),
    [modal, setModal] = useState(null),
    [sync, status] = useState("Conectando…"),
    [ready, loaded] = useState("loading");
  const { ending, expires } = usePanelSession(demo, cases);
  const reminder = ending && (
    <p className="sessionWarning" role="alert">
      La sesión vence a las {new Date(expires).toLocaleTimeString("es-UY")}.
      Guardá los cambios para no perderlos.
    </p>
  );
  const [attempt, retry] = useState(0),
    [refresh, syncNow] = useState(0);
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
  const [noteFor, setNoteFor] = useState(null);
  const [failed, setFailed] = useState(null);
  function go(c, note = false) {
    if (c.archived)
      return toast("Reactivá la ficha desde Pacientes → Archivados.");
    select(c.id);
    setMode("sheet");
    search("");
    navigate(0);
    setNoteFor(note ? c.id : null);
  }
  function switchMode(next) {
    setNoteFor(null);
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
        toast.error("No se pudo guardar la revisión.");
        return;
      }
      update(id, (c) => ({
        seen: c.records.every((r) => keys.includes(r.key)),
      }));
    } else update(id, { seen: true });
    toast.success("Marcado como revisado");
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
    };
  }, [api, attempt]);
  const p = cases.find((c) => c.id === id),
    Dialog = dialogs[modal?.type];
  const selected = mode === "sheet" || mode === "review" ? p?.id : null;
  useEffect(() => {
    if (!selected || p.loaded || failed === selected) return;
    let active = true;
    api
      .detail(selected)
      .then((fields) => {
        if (active)
          update(selected, (c) => ({
            ...fields,
            name: fields.name?.trim() || c.name,
          }));
      })
      .catch(() => {
        if (active) setFailed(selected);
      });
    return () => {
      active = false;
    };
  }, [api, selected, p?.loaded, failed]);
  useEffect(() => {
    if (selected && p.loaded && noteFor === selected) {
      setNoteFor(null);
      open("note");
    }
  }, [selected, p?.loaded, noteFor]);
  const latest = p?.recent?.at(-1);
  const recorded = p?.records?.at(-1);
  const stale =
    selected &&
    p.loaded &&
    latest &&
    (!recorded ||
      latest.at > recorded.at ||
      (latest.at === recorded.at && latest.key !== recorded.key));
  useEffect(() => {
    if (!stale || failed === selected) return;
    let active = true;
    api
      .history(selected)
      .then((records) => {
        if (active) update(selected, { records });
      })
      .catch(() => {
        if (active) setFailed(selected);
      });
    return () => {
      active = false;
    };
  }, [api, selected, stale, failed, latest?.at, latest?.key]);
  const value = {
    saveDraft(id, kind, fields) {
      api.draft(id, kind, fields, (text) =>
        update(id, (c) => ({
          draftStatus: { ...c.draftStatus, [kind]: draftMessages[text] },
        })),
      );
    },
    async archive(c) {
      if (!c.archived) setModal({ ...modal, busy: true });
      try {
        const { archived } = await api.profile(
          c.archived ? "reactivate" : "archive",
          c.id,
          {},
        );
        update(c.id, { archived });
        if (archived) {
          close();
          select(null);
          switchMode("patients");
        }
        toast.success(archived ? "Ficha archivada" : "Ficha reactivada");
      } catch (error) {
        if (!c.archived) setModal(modal);
        toast.error(
          error.code === "DRAFT_PENDING"
            ? "No se archivó la ficha. Volvé a intentar para guardar el borrador."
            : error.status === 422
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
    sync,
    refresh: () => syncNow((n) => n + 1),
    open,
    close,
    update,
    add: (c) => patients((list) => [...list, { ...c, loaded: true }]),
  };
  return (
    <TrackingProvider>
      <Context.Provider value={value}>
        <PanelPoller
          ready={ready}
          mode={mode}
          tab={tab}
          api={api}
          refresh={refresh}
          demo={demo}
          followup={followup}
          cloud={cloud}
          patients={patients}
          setCalendar={setCalendar}
          status={status}
        />
        <Header
          demo={demo}
          cloud={cloud}
          programsAvailable={cloud}
          followup={followup}
          cases={cases}
          mode={mode}
          switchMode={switchMode}
        />

        {!Dialog && reminder}
        <div className="shell">
          <aside id="agenda" hidden={!["review", "sheet"].includes(mode)}>
            {["review", "sheet"].includes(mode) && (
              <Sidebar
                key={mode}
                choose={(c) => {
                  setNoteFor(null);
                  setFailed(null);
                  select(c.id);
                  navigate(0);
                }}
              />
            )}
          </aside>
          <main id="detail">
            {mode === "professional" ? <ProfessionalProfile demo={demo} /> : ready === "loading" ? (
              <span className="loading" role="status">
                Cargando…
              </span>
            ) : ready === "error" ? (
              <section>
                No pudimos cargar las fichas.{" "}
                <button
                  onClick={() => {
                    loaded("loading");
                    retry((n) => n + 1);
                  }}
                >
                  Reintentar
                </button>
              </section>
            ) : mode === "patients" ? (
              <Directory />
            ) : mode === "calendar" ? (
              <Calendar />
            ) : mode === "tracking" ? (
              <Tracking />
            ) : mode === "programs" ? (
              <Programs />
            ) : p && (!p.loaded || stale) ? (
              failed === id ? (
                <section>
                  No pudimos cargar la ficha.{" "}
                  <button onClick={() => setFailed(null)}>Reintentar</button>
                </section>
              ) : (
                <span role="status">Cargando ficha…</span>
              )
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
        {Dialog ? (
          <Modal
            key={
              modal.type + (modal.program?.id ?? "") + (modal.patient?.id ?? "")
            }
            busy={modal.busy}
            labelledBy={modal.labelledBy}
            describedBy={modal.describedBy}
          >
            {reminder}
            <Dialog {...modal} />
            <Notifications />
          </Modal>
        ) : (
          <Notifications />
        )}
      </Context.Provider>
    </TrackingProvider>
  );
}
