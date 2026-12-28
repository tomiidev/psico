import { useState, Fragment } from "react";
import { usePanel, Title, Portrait } from "../panel/context";
import { newPatient } from "../../application/consultation.mjs";
import { stamp } from "../../domain/calendar.mjs";
import { History } from "./Notes";
import { Summary } from "./Summary";
import { PatientAgenda } from "../agenda/Calendar";
import { FollowUp } from "../tracking/Tracking";
import { Relations } from "../relations/Relations";

export function Sheet() {
  const { followup, p, open, tab, navigate, nextLabel } = usePanel(),
    last = p.notes[0]?.date || (!p.fresh ? "8 dic" : "");
  return (
    <>
      <div className="row head">
        <div className="row">
          <Portrait c={p} />
          <div>
            <h1>{p.name || p.id}</h1>
            <small>
              {p.id} · {nextLabel(p)}
              {last && " · Última evolución " + last}
            </small>
          </div>
        </div>
        <div className="tools">
          <button onClick={() => open("booking")}>＋ Agendar sesión</button>
          <button className="primary" onClick={() => open("note")}>
            {p.draft ? "Continuar nota" : "＋ Nueva nota"}
          </button>
        </div>
      </div>
      <div className="tabs">
        {[
          "Resumen",
          "Historia clínica",
          "Evoluciones",
          "Seguimiento",
          "Mapa de relaciones",
          "Documentos",
          "Datos personales",
        ].map((label, i) =>
          !followup && i === 3 ? null : (
            <button
              key={i}
              className={tab === i ? "chosen" : ""}
              onClick={() => navigate(i)}
            >
              {label}
            </button>
          ),
        )}
      </div>
      {[
        <Overview />,
        <PatientForm type="clinical" />,
        <History />,
        <FollowUp />,
        <Relations />,
        <Documents />,
        <PatientForm type="personal" />,
      ].map((element, i) =>
        tab === i ? <Fragment key={i}>{element}</Fragment> : null,
      )}
    </>
  );
}
function Overview() {
  const { followup, p, navigate } = usePanel();
  const focus =
    p.clinical?.next || p.notes[0]?.body || p.clinical?.reason || p.plan;
  const path = p.notes.find((n) => n.path)?.path || p.path,
    fromNote = !p.clinical?.next && p.notes.length;
  const title = fromNote
    ? "Última evolución"
    : !p.clinical?.next && p.clinical?.reason
      ? "Motivo de consulta"
      : "Para retomar";
  const empty = p.fresh && !p.records?.length,
    first = empty && !p.notes.length && !p.clinical;
  return (
    <>
      <PatientAgenda />
      {first && (
        <section>
          <h2>Primeros pasos</h2>
          <p>
            Podés empezar con una nota o registrar el motivo de consulta. Los
            datos de contacto son opcionales.
          </p>
          <div className="row start">
            <button className="primary" onClick={() => navigate(1)}>
              Completar historia
            </button>
            {followup && (
              <button onClick={() => navigate(3)}>
                Configurar seguimiento
              </button>
            )}
          </div>
        </section>
      )}
      <div className="grid recap">
        <section>
          <h3>{title}</h3>
          <p className="entry">{focus}</p>
          <button className="link" onClick={() => navigate(fromNote ? 2 : 1)}>
            {fromNote ? "Ver evoluciones →" : "Historia clínica →"}
          </button>
        </section>
        <section className="mapPreview">
          <h3>Mapa de relaciones</h3>
          {path ? (
            <div className="miniPath">
              {path.map((t, i) => (
                <Fragment key={i}>
                  {i > 0 && <span>→</span>}
                  <b>{t}</b>
                </Fragment>
              ))}
            </div>
          ) : (
            <p>Agregá una secuencia al revisar una evolución.</p>
          )}
          <button className="link" onClick={() => navigate(4)}>
            Abrir mapa →
          </button>
        </section>
      </div>
      {followup &&
        (!empty ? (
          <Summary />
        ) : (
          !first && (
            <section>
              <h2>Seguimiento</h2>
              <p>Aún no hay respuestas del paciente.</p>
              <button className="primary" onClick={() => navigate(3)}>
                Abrir seguimiento
              </button>
            </section>
          )
        ))}
    </>
  );
}

const normalize = (s) =>
  s.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function PatientForm({ type }) {
  const {
    demo,
    followup,
    p,
    cases,
    api,
    add,
    update,
    flash,
    go,
    close,
    saveDraft,
    archive,
  } = usePanel();
  const create = type === "create",
    clinical = type === "clinical";
  const [busy, lock] = useState(false),
    [error, warn] = useState(""),
    [draft, edit] = useState({});
  const buffer = create ? draft : p.buffers?.[type];
  const values = buffer || (clinical ? p.clinical : p) || {};
  function change(e) {
    const data = Object.fromEntries(new FormData(e.currentTarget.form));
    warn("");
    if (create) edit(data);
    else {
      update(p.id, (c) => ({ buffers: { ...c.buffers, [type]: data } }));
      saveDraft(p.id, type, data);
    }
  }
  async function save(e) {
    e.preventDefault();
    const note = e.nativeEvent.submitter?.name === "note";
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    for (const k in fields) fields[k] = fields[k].trim();
    if (!clinical && !fields.name) return warn("Ingresá un nombre.");
    if (create) Object.assign(fields, { phone: "", birth: "" });
    lock(true);
    try {
      const { id, paused } = await api.profile(
        type,
        create ? undefined : p.id,
        fields,
      );
      if (create) {
        const c = newPatient(id, fields);
        add(c);
        close();
        go(c, note);
      } else
        update(id, (c) => ({
          ...(clinical ? { clinical: fields } : fields),
          buffers: { ...c.buffers, [type]: null },
          draftStatus: { ...c.draftStatus, [type]: null },
        }));
      flash(
        followup && paused
          ? "Datos guardados. Seguimiento pausado."
          : create
            ? "Ficha creada"
            : "Cambios guardados",
      );
    } catch {
      warn("No se pudo guardar. Revisá los datos y la conexión.");
    } finally {
      lock(false);
    }
  }
  const field = (name, label, type = "text", props = {}) => (
    <label>
      {label}
      <input
        name={name}
        type={type}
        value={values[name] || ""}
        disabled={busy}
        onChange={change}
        {...props}
      />
    </label>
  );
  const form = (
    <form onSubmit={save} className={clinical ? "clinical" : ""}>
      {clinical ? (
        Object.entries({
          reason: "Motivo de consulta",
          background: "Antecedentes relevantes",
          goals: "Objetivos acordados",
          next: "Para retomar en la próxima sesión",
        }).map(([name, label]) => (
          <label key={name}>
            {label}
            <textarea
              name={name}
              maxLength={10000}
              disabled={busy}
              value={values[name] || ""}
              onChange={change}
            />
          </label>
        ))
      ) : (
        <>
          {field("name", "Nombre y apellido", "text", {
            required: true,
            maxLength: 90,
            autoComplete: "off",
            autoFocus: create,
          })}
          {field(
            "email",
            demo ? "Correo para seguimientos · opcional" : "Correo · opcional",
            "email",
            {
              maxLength: 254,
            },
          )}
          {!create && (
            <div className="pair">
              {field("phone", "Teléfono", "tel", { maxLength: 40 })}
              {field("birth", "Fecha de nacimiento", "date", {
                max: new Date().toISOString().slice(0, 10),
              })}
            </div>
          )}
        </>
      )}
      {create ? (
        <>
          <p id="similar">
            {cases.some(
              (c) => normalize(c.name) === normalize(values.name || ""),
            ) &&
              "Ya existe una ficha con este nombre. Verificá si es la misma persona."}
          </p>
          <small>
            Usá datos ficticios. Crear la ficha no envía correos. Sin
            diagnóstico ni atención de urgencias.
          </small>
          <div className="row actions">
            <button disabled={busy} className="primary">
              Crear ficha
            </button>
            <button disabled={busy} name="note">
              Crear y escribir nota
            </button>
          </div>
          <p role="alert">{error}</p>
        </>
      ) : (
        <div className="row">
          <button className="primary" disabled={busy}>
            Guardar cambios
          </button>
          <small role="alert">
            {error ||
              (buffer
                ? demo
                  ? "Borrador · Guardá antes de recargar"
                  : p.draftStatus?.[type] ||
                    "Borrador recuperado · Confirmá los cambios"
                : "")}
          </small>
        </div>
      )}
    </form>
  );
  return create ? (
    <>
      <Title>Nuevo paciente</Title>
      {form}
    </>
  ) : (
    <section>
      <h2>{clinical ? "Historia clínica" : "Datos personales"}</h2>
      <p>
        {clinical
          ? "Completá solo lo relevante. Lo que escribas en el último campo aparecerá en el resumen."
          : !demo
            ? "Solo para identificar y contactar al paciente."
            : "Solo para identificar y contactar al paciente. Si cambiás el correo, se pausa su programación."}
      </p>
      {form}
      {!demo && !clinical && (
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() => archive(p)}
        >
          Archivar paciente
        </button>
      )}
    </section>
  );
}

function Documents() {
  const { p, update, api, flash, cloud } = usePanel(),
    maxMB = cloud ? 3 : 5,
    [status, set] = useState("");
  async function upload(e) {
    const input = e.target,
      file = input.files[0];
    if (!file) return;
    set("Guardando…");
    try {
      if (file.size > maxMB * 1048576) throw Error();
      const base64 = await new Promise((ok, no) => {
        const reader = new FileReader();
        reader.onload = () => ok(reader.result.split(",")[1]);
        reader.onerror = no;
        reader.readAsDataURL(file);
      });
      const doc = await api.profile("document", p.id, {
        title: file.name,
        base64,
      });
      update(p.id, (c) => ({ docs: [doc, ...(c.docs || [])] }));
      set("");
      flash("Documento adjuntado");
    } catch {
      set(
        "No se pudo guardar. Verificá que sea un PDF de hasta " +
          maxMB +
          " MB.",
      );
    } finally {
      input.value = "";
    }
  }
  return (
    <section>
      <h2>Documentos</h2>
      <p>
        PDF de hasta {maxMB} MB. Usá solo documentos ficticios sin
        identificadores.
      </p>
      <label className="upload">
        Adjuntar PDF
        <input
          type="file"
          disabled={status === "Guardando…"}
          accept=".pdf,application/pdf"
          onChange={upload}
        />
      </label>
      <p role="alert" id="uploadStatus">
        {status}
      </p>
      {p.docs?.length ? (
        p.docs.map((d) => (
          <div className="row file" key={d.num}>
            <div>
              {d.title}
              <br />
              <small>{stamp(d.at)}</small>
            </div>
            <a download="documento.pdf" href={"/file/" + p.id + "/" + d.num}>
              Descargar
            </a>
          </div>
        ))
      ) : (
        <p>Todavía no hay documentos.</p>
      )}
    </section>
  );
}
