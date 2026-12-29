import { validationFeedback } from "../formValidation";
import { toast } from "../Notifications";
import { ActionButton } from "../ActionButton";
import { useState, useRef } from "react";
import { usePanel, Title } from "../panel/context";
import { prepareNote } from "../../application/consultation.mjs";
import { today, ymd, stamp } from "../../domain/calendar.mjs";
import { shortDay } from "../../domain/relations.mjs";
export function History() {
  const { p, open, calendar } = usePanel();
  const notes =
    p.notes.length || p.fresh
      ? p.notes
      : [{ body: p.note + "\n" + p.plan, date: "8 dic" }];
  const sessions = groupNotesBySession(notes);
  return (
    <section>
      <h2>Evolución</h2>
      <p>Notas organizadas por sesión, de la más reciente a la más antigua.</p>
      {sessions.length ? (
        <div className="evolutionSessions">
          {sessions.map((session, index) => (
            <SessionGroup
              key={session.key}
              session={session}
              patient={p}
              calendarRows={calendar.rows}
              expanded={index === 0}
            />
          ))}
        </div>
      ) : (
        <>
          <p>Todavía no hay evoluciones confirmadas.</p>
          <button className="primary" onClick={() => open("note")}>
            Escribir primera nota
          </button>
        </>
      )}
    </section>
  );
}

function groupNotesBySession(notes) {
  const groups = new Map();
  notes.forEach((note, index) => {
    const key = note.sessionDay
      ? `session:${note.sessionDay}`
      : `note:${note.at || note.num || index}`;
    const group = groups.get(key) ?? {
      key,
      sessionDay: note.sessionDay || null,
      notes: [],
    };
    group.notes.push({ note, index });
    groups.set(key, group);
  });
  return [...groups.values()];
}

function SessionGroup({ session, patient, calendarRows, expanded }) {
  const matchingSessions = session.sessionDay
    ? calendarRows.filter(
        (row) =>
          row.id === patient.id && ymd(row.start) === session.sessionDay,
      )
    : [];
  const appointment = matchingSessions.length === 1 ? matchingSessions[0] : null;
  const latestNote = session.notes[0]?.note;
  return (
    <details className="evolutionSession" open={expanded}>
      <summary>
        <div className="evolutionSessionHeading">
          <strong>
            {session.sessionDay
              ? `Sesión ${shortDay(session.sessionDay)}`
              : "Sin fecha de sesión"}
          </strong>
          <small>
            {session.notes.length}{" "}
            {session.notes.length === 1 ? "nota" : "notas"}
            {!session.sessionDay && latestNote?.date && (
              <> · Cargada {latestNote.date}</>
            )}
          </small>
        </div>
        {appointment?.attendance === "attended" && (
          <span className="attendanceStatus attended">Asistió</span>
        )}
        {appointment?.attendance === "no_show" && (
          <span className="attendanceStatus no_show">No asistió</span>
        )}
        {appointment && !appointment.attendance && (
          <span className="attendanceStatus unrecorded">Sin registrar</span>
        )}
      </summary>
      <div className="evolutionSessionNotes">
        {session.notes.map(({ note, index }) => (
          <Entry
            key={note.at || note.num || index}
            n={note}
            p={patient}
          />
        ))}
      </div>
    </details>
  );
}

function Entry({ n, p }) {
  const { api, update } = usePanel();
  const [editing, edit] = useState(false),
    [busy, lock] = useState(false),
    [error, warn] = useState("");
  const revisions = n.corrections ?? [];
  async function correct(event) {
    event.preventDefault();
    const { body, reason } = Object.fromEntries(
      new FormData(event.currentTarget),
    );
    if (!body.trim() || body === n.body || !reason.trim())
      return warn("Modificá el texto e indicá el motivo.");
    lock(true);
    try {
      let noteNum = n.num;
      if (!noteNum) {
        const created = await api.profile("note", p.id, {
          body: n.body,
          path: null,
          sessionDay: n.sessionDay ?? null,
        });
        if (!created?.num) throw new Error("No se pudo crear el registro");
        noteNum = created.num;
        update(p.id, (c) => ({
          fresh: true,
          notes: [
            {
              ...n,
              num: noteNum,
              at: created.at,
              date: stamp(created.at),
              original: n.body,
              corrections: [],
            },
            ...c.notes,
          ],
        }));
      }
      const result = await api.profile("correct", p.id, {
        note: noteNum,
        version: revisions.length,
        body,
        reason,
      });
      update(p.id, (c) => ({
        notes: c.notes.map((item) =>
          item.num !== noteNum
            ? item
            : {
                ...item,
                original: item.original ?? item.body,
                body,
                corrections: [...revisions, { ...result, body, reason }],
              },
        ),
      }));
      toast.success("Corrección guardada");
      edit(false);
      warn("");
    } catch {
      warn(
        "No se pudo corregir. Verificá la conexión y si existe una versión posterior.",
      );
    } finally {
      lock(false);
    }
  }
  const ref = useRef();
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        p.id + " · " + (n.at ? n.date : "8 dic 2026") + "\n" + n.body,
      );
      toast.success("Texto copiado");
    } catch {
      const r = document.createRange();
      r.selectNodeContents(ref.current);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      toast("Texto seleccionado · Ctrl+C");
    }
  }
  return (
    <article className="evolutionEntry">
      <div className="evolutionNoteHeader">
        <div>
          <small>Cargado {n.date || "sin fecha"}</small>
        </div>
        <div className="evolutionNoteActions">
          <ActionButton className="link" onClick={copy}>
            Copiar para HCE
          </ActionButton>
          {!editing && (
            <button
              type="button"
              className="link"
              onClick={() => edit(true)}
            >
              Corregir evolución
            </button>
          )}
        </div>
      </div>
      {!editing && (
        <p className="entry" ref={ref}>
          {n.body}
        </p>
      )}
      {!!revisions.length && (
        <details>
          <summary>
            Corregida el {stamp(revisions.at(-1).at)} · Ver historial
          </summary>
          <h4>Texto original</h4>
          <p className="entry">{n.original}</p>
          {revisions.map((r) => (
            <div key={r.version}>
              <h4>
                Corrección {r.version} · {stamp(r.at)} · Profesional
              </h4>
              <p>Motivo: {r.reason}</p>
              <p className="entry">{r.body}</p>
            </div>
          ))}
        </details>
      )}
      {editing ? (
        <form
          className="evolutionCorrectionForm"
          onSubmit={correct}
          {...validationFeedback(warn)}
        >
          <div className="evolutionCorrectionHeading">
            <div>
              <h4>Corregir evolución</h4>
              <p>El original y las correcciones anteriores quedarán guardados.</p>
            </div>
            <button
              type="button"
              className="audioUpload"
              disabled
              aria-label="Subir audio; disponible próximamente"
              title="Subir audio · Próximamente"
            >
              <svg
                aria-hidden="true"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 15V3m-4 4 4-4 4 4" />
                <path d="M5 12v8h14v-8" />
              </svg>
              <span>Audio</span>
            </button>
          </div>
          <label>
            Texto corregido
            <textarea
              required
              maxLength={30000}
              name="body"
              defaultValue={n.body}
              disabled={busy}
            />
          </label>
          <label>
            Motivo de la corrección
            <input
              required
              maxLength={500}
              name="reason"
              disabled={busy}
              placeholder="Qué necesitás precisar o corregir"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="evolutionCorrectionActions">
            <button className="primary" aria-busy={busy} disabled={busy}>
              Guardar corrección
            </button>
            <button type="button" disabled={busy} onClick={() => edit(false)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
    </article>
  );
}
export function Editor() {
  const { demo, p, tab, api, update, navigate, close, saveDraft } = usePanel(),
    [review, set] = useState(false),
    [busy, lock] = useState(false),
    [warning, warn] = useState(""),
    ref = useRef();
  const events = p.noteFields?.events ?? [
    p.noteFields?.first ?? "",
    p.noteFields?.last ?? "",
  ];
  function draft(value, field = "body") {
    const noteFields = { ...p.noteFields, body: p.draft, [field]: value };
    update(p.id, { draft: noteFields.body, noteFields });
    saveDraft(p.id, "note", noteFields);
  }
  async function save(e) {
    e.preventDefault();
    const { noteDay } = e.currentTarget.elements;
    let note;
    try {
      note = prepareNote(p.draft, events, noteDay.value);
    } catch (e) {
      return warn(e.message);
    }
    lock(true);
    try {
      const { at, num } = await api.profile("note", p.id, note);
      update(p.id, (c) => ({
        draft: "",
        noteFields: null,
        draftStatus: { ...c.draftStatus, note: null },
        notes: [{ ...note, at, num, date: stamp(at) }, ...c.notes],
      }));
      close();
      navigate(2);
      toast.success("Evolución guardada");
    } catch {
      warn("No se pudo guardar. Tu borrador sigue disponible.");
      lock(false);
    }
  }
  const body = (
    <textarea
      ref={ref}
      id="body"
      disabled={busy}
      maxLength={30000}
      aria-label="Nota"
      autoFocus
      value={p.draft}
      onChange={(e) => draft(e.target.value)}
      placeholder={warning || "Qué relató, qué trabajaron y qué acordaron…"}
    />
  );
  return (
    <>
      <Title>
        {review ? "Revisar" : "Nota"} · {p.name} · {p.id}
      </Title>
      {!demo && (
        <small role="status">
          {p.draftStatus?.note ||
            (p.draft
              ? "Borrador recuperado"
              : "Los borradores se guardan en la ficha.")}
        </small>
      )}
      {review ? (
        <form onSubmit={save}>
          <label>Evolución editable{body}</label>
          <label>
            Fecha de sesión (opcional)
            <input
              id="noteDay"
              value={p.noteFields?.noteDay ?? ""}
              onChange={(e) => draft(e.target.value, "noteDay")}
              type="date"
              max={ymd(today())}
              disabled={busy}
            />
          </label>
          <details
            open={tab === 4 || events.length > 2 || events.some(Boolean)}
          >
            <summary>Agregar secuencia al mapa (opcional)</summary>
            {events.map((value, i) => (
              <div className="row" key={i}>
                <input
                  id={i === 0 ? "first" : i === 1 ? "last" : "event-" + i}
                  aria-label={"Evento " + (i + 1)}
                  value={value}
                  onChange={(e) =>
                    draft(events.with(i, e.target.value), "events")
                  }
                  disabled={busy}
                  maxLength={300}
                  placeholder={
                    i === 0
                      ? "Qué ocurrió primero"
                      : i === 1
                        ? "Qué ocurrió después"
                        : "Evento " + (i + 1)
                  }
                />
                {events.length > 2 && (
                  <button
                    type="button"
                    className="link"
                    disabled={busy}
                    aria-label={"Quitar evento " + (i + 1)}
                    onClick={() =>
                      draft(
                        events.filter((_, j) => j !== i),
                        "events",
                      )
                    }
                  >
                    Quitar
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={() => draft([...events, ""], "events")}
            >
              ＋ Agregar evento
            </button>
          </details>
          <p id="warn" role="alert">
            {warning ||
              "Confirmá el código y el contenido antes de copiar a la HCE."}
          </p>
          <button className="primary" aria-busy={busy} disabled={busy}>
            Confirmar evolución
          </button>
        </form>
      ) : (
        <>
          {demo && (
            <p>Solo datos ficticios. El borrador se pierde al recargar.</p>
          )}
          {demo && (
            <button
              className="link"
              onClick={() => {
                if (!p.draft.trim())
                  draft(
                    "Relata que después de una reunión se acostó tarde. Acordamos registrar horarios.",
                  );
                ref.current.focus();
              }}
            >
              Usar dictado de ejemplo
            </button>
          )}
          {body}
          <button
            className="primary"
            onClick={() => {
              if (!p.draft.trim()) {
                warn("Escribí una nota para continuar");
                ref.current.focus();
              } else {
                warn("");
                set(true);
              }
            }}
          >
            Revisar evolución →
          </button>
        </>
      )}
      <p>
        <small>
          Apoyo descriptivo sin diagnóstico. Requiere revisión profesional.
        </small>
      </p>
    </>
  );
}
