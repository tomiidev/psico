import { validationFeedback } from "../formValidation";
import { toast } from "../Notifications";
import { ActionButton } from "../ActionButton";
import { useState, useRef } from "react";
import { usePanel, Title } from "../panel/context";
import { prepareNote } from "../../application/consultation.mjs";
import { today, ymd, stamp } from "../../domain/calendar.mjs";
import { shortDay } from "../../domain/relations.mjs";
export function History() {
  const { p, open } = usePanel();
  const notes = p.fresh
    ? p.notes
    : [...p.notes, { body: p.note + "\n" + p.plan, date: "8 dic" }];
  return notes.length ? (
    notes.map((n, i) => <Entry key={n.at || i} n={n} p={p} />)
  ) : (
    <section>
      <h2>Evoluciones</h2>
      <p>Todavía no hay evoluciones confirmadas.</p>
      <button className="primary" onClick={() => open("note")}>
        Escribir primera nota
      </button>
    </section>
  );
}
function Entry({ n, p }) {
  const { demo, api, update } = usePanel();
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
      const result = await api.profile("correct", p.id, {
        note: n.num,
        version: revisions.length,
        body,
        reason,
      });
      update(p.id, (c) => ({
        notes: c.notes.map((item) =>
          item.num !== n.num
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
    <section>
      <div className="row">
        <h3>
          {n.sessionDay && "Sesión " + shortDay(n.sessionDay) + " · Carga "}
          {n.date} · {p.name} · {p.id}
        </h3>
        <ActionButton className="link" onClick={copy}>
          Copiar para HCE
        </ActionButton>
      </div>
      <p className="entry" ref={ref}>
        {n.body}
      </p>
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
      {!demo &&
        n.num &&
        (editing ? (
          <form onSubmit={correct} {...validationFeedback(warn)}>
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
              <input required maxLength={500} name="reason" disabled={busy} />
            </label>
            <p role="alert">
              {error ||
                "Se conservarán el original y todas las versiones anteriores."}
            </p>
            <div className="row">
              <button className="primary" aria-busy={busy} disabled={busy}>
                Guardar corrección
              </button>
              <button type="button" disabled={busy} onClick={() => edit(false)}>
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <button className="link" onClick={() => edit(true)}>
            Corregir evolución
          </button>
        ))}
    </section>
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
