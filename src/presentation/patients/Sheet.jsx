import identity from "../../domain/identity.cjs";
import { toast } from "../Notifications";
import { useState, useEffect, Fragment } from "react";
import { usePanel, Title, Portrait } from "../panel/context";
import { newPatient } from "../../application/consultation.mjs";
import { stamp, ymd, hm } from "../../domain/calendar.mjs";
import { History } from "./Notes";
import { Summary } from "./Summary";
import { PatientAgenda } from "../agenda/Calendar";
import { FollowUp } from "../tracking/Tracking";
import { Relations } from "../relations/Relations";
import { PatientPrograms } from "../programs/Programs";

export function Sheet() {
  const { followup, demo, p, open, tab, navigate, nextLabel } = usePanel(),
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
          "Evolución",
          "Seguimiento",
          "Mapa de relaciones",
          "Documentos",
          "Datos personales",
          "Proceso terapéutico",
          ...(demo ? ["Programas"] : []),
        ].map((label, i) =>
          !followup && i === 3 ? null : (
            <button
              key={i}
              className={tab === i ? "chosen" : ""}
              disabled={label === "Documentos"}
              aria-label={
                label === "Documentos"
                  ? "Documentos, temporalmente no disponible"
                  : undefined
              }
              title={
                label === "Documentos"
                  ? "Temporalmente no disponible"
                  : undefined
              }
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
        <Therapy />,
        ...(demo ? [<PatientPrograms patient={p} />] : []),
      ].map((element, i) =>
        tab === i ? <Fragment key={i}>{element}</Fragment> : null,
      )}
    </>
  );
}

function Therapy() {
  const { p, api, update, calendar } = usePanel();
  const [objective, setObjective] = useState("");
  const [carry, setCarry] = useState("");
  const [agreements, setAgreements] = useState("");
  const [perspective, setPerspective] = useState("");
  const [sessionDay, setSessionDay] = useState(ymd(Date.now()));
  const [appointmentNum, setAppointmentNum] = useState("");
  const [busy, setBusy] = useState(false);
  const therapy = p.therapy ?? { objectives: [], sessions: [] };
  const objectives = therapy.objectives ?? [];
  const sessions = therapy.sessions ?? [];
  const appointments = calendar.rows.filter(
    (row) => row.id === p.id && ymd(row.start) === sessionDay,
  );
  useEffect(() => {
    setAppointmentNum((current) =>
      appointments.some((row) => String(row.num) === current)
        ? current
        : appointments.length === 1
          ? String(appointments[0].num)
          : "",
    );
  }, [p.id, sessionDay, calendar.version]);
  async function save(next) {
    setBusy(true);
    try {
      const result = await api.profile("therapy", p.id, { value: next });
      update(p.id, { therapy: result.therapy });
      toast.success("Proceso actualizado");
      return true;
    } catch (error) {
      toast.error(
        error.status === 422
          ? "El servidor rechazó el guardado. Reiniciá la demo y probá de nuevo."
          : "No se pudo guardar. El texto quedó disponible para reintentar.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  function changeObjective(id, status) {
    save({
      objectives: objectives.map((item) =>
        item.id === id ? { ...item, status } : item,
      ),
      sessions,
    });
  }
  async function addObjective(event) {
    event.preventDefault();
    const text = objective.trim();
    if (!text) return;
    const saved = await save({
      objectives: [
        ...objectives,
        { id: crypto.randomUUID(), text, status: "active" },
      ],
      sessions,
    });
    if (saved) setObjective("");
  }
  async function closeSession(event) {
    event.preventDefault();
    const linked = appointments.find((row) => String(row.num) === appointmentNum);
    const entry = {
      at: Date.now(),
      sessionDay,
      appointmentNum: linked?.num ?? null,
      attendance: linked?.attendance ?? "unrecorded",
      carry: carry.trim(),
      agreements: agreements.trim(),
      perspective: perspective.trim(),
    };
    const saved = await save({ objectives, sessions: [...sessions, entry] });
    if (!saved) return;
    setCarry("");
    setAgreements("");
    setPerspective("");
  }
  return (
    <div className="therapyPage">
      <section className="therapyIntro">
        <span className="therapyEyebrow">PLAN DE TRABAJO</span>
        <h2>Proceso terapéutico</h2>
        <p>
          Objetivos acordados y próximos pasos. Las notas clínicas de cada
          encuentro se registran en Evolución.
        </p>
      </section>
      <div className="grid therapyGrid">
        <section className="therapyCard">
          <div className="therapySectionHead">
            <div>
              <span className="therapyStep">01 · OBJETIVOS</span>
              <h2>Objetivos acordados</h2>
              <p>En palabras del paciente; pueden revisarse con el tiempo.</p>
            </div>
          </div>
          {objectives.length ? (
            <div className="therapyList">
              {objectives.map((item) => (
                <article key={item.id} className="therapyObjective">
                  <p>{item.text}</p>
                  <label>
                    Estado
                    <select
                      disabled={busy}
                      value={item.status}
                      onChange={(e) => changeObjective(item.id, e.target.value)}
                    >
                      <option value="active">En curso</option>
                      <option value="paused">En pausa</option>
                      <option value="done">Cumplido</option>
                    </select>
                  </label>
                </article>
              ))}
            </div>
          ) : (
            <p className="therapyEmpty">
              Todavía no hay objetivos. Agregá uno para dejar claro qué están
              trabajando.
            </p>
          )}
          <form className="therapyForm" onSubmit={addObjective}>
            <label>
              Nuevo objetivo
              <textarea
                placeholder="Ej.: Reconocer situaciones en las que me cuesta poner límites"
                maxLength={500}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
              />
            </label>
            <button className="primary" disabled={busy || !objective.trim()}>
              Agregar objetivo
            </button>
          </form>
        </section>
        <section className="therapyCard">
          <div className="therapySectionHead">
            <div>
              <span className="therapyStep">02 · CONTINUIDAD</span>
              <h2>Cierre de sesión</h2>
              <p>Dejá a mano qué retomar y los acuerdos para la próxima.</p>
            </div>
          </div>
          <form
            className="therapyForm therapySessionForm"
            onSubmit={closeSession}
          >
            <label className="therapyDate">
              Fecha de sesión
              <input
                name="sessionDay"
                type="date"
                required
                value={sessionDay}
                onChange={(event) => setSessionDay(event.target.value)}
              />
            </label>
            <label className="therapyAppointment">
              Sesión de agenda
              <select
                value={appointmentNum}
                onChange={(event) => setAppointmentNum(event.target.value)}
              >
                <option value="">Sin sesión vinculada</option>
                {appointments.map((row) => (
                  <option value={row.num} key={row.num}>
                    {hm(row.start)} · {row.minutes} min
                  </option>
                ))}
              </select>
              <small>La asistencia registrada en Agenda se muestra en este cierre.</small>
            </label>
            <label className="therapyCarry">
              Para retomar
              <textarea
                placeholder="¿Qué quiere traer el paciente al próximo encuentro?"
                maxLength={3000}
                value={carry}
                onChange={(e) => setCarry(e.target.value)}
              />
            </label>
            <label>
              Acuerdos para el próximo encuentro
              <textarea
                placeholder="Anotá los pasos o acuerdos que definieron juntos"
                maxLength={3000}
                value={agreements}
                onChange={(e) => setAgreements(e.target.value)}
              />
            </label>
            <label>
              Perspectiva del paciente
              <textarea
                placeholder="¿Cómo entiende el paciente el seguimiento? ¿Qué contexto quiere agregar?"
                maxLength={3000}
                value={perspective}
                onChange={(e) => setPerspective(e.target.value)}
              />
            </label>
            <button
              className="primary"
              disabled={
                busy ||
                (!carry.trim() && !agreements.trim() && !perspective.trim())
              }
            >
              Guardar cierre
            </button>
          </form>
          <div className="therapyHistory">
            <h3>Encuentros anteriores</h3>
            {sessions.length ? (
              [...sessions].reverse().map((item, i) => {
                const linked = calendar.rows.find(
                  (row) => row.num === item.appointmentNum,
                );
                const attendance = linked
                  ? linked.attendance || "unrecorded"
                  : item.attendance;
                const label =
                  attendance === "attended"
                    ? "Asistió"
                    : attendance === "no_show"
                      ? "No asistió"
                      : "Sin registrar";
                return (
                  <details
                    className="therapySession"
                    key={item.at + ":" + i}
                  >
                    <summary>
                      <strong>{item.sessionDay}</strong>
                      <span
                        className={`attendanceStatus ${attendance || "unrecorded"}`}
                      >
                        Asistencia · {label}
                      </span>
                    </summary>
                    <div className="therapySessionDetails">
                      {item.carry && (
                        <p>
                          <b>Para retomar:</b> {item.carry}
                        </p>
                      )}
                      {item.agreements && (
                        <p>
                          <b>Acuerdos:</b> {item.agreements}
                        </p>
                      )}
                      {item.perspective && (
                        <p>
                          <b>Perspectiva:</b> {item.perspective}
                        </p>
                      )}
                    </div>
                  </details>
                );
              })
            ) : (
              <p className="therapyEmpty">
                Los cierres guardados van a aparecer acá.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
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
    first = empty && !p.notes.length && !p.clinical,
    lastSession = p.therapy?.sessions?.at(-1);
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
      {lastSession &&
        (lastSession.carry ||
          lastSession.agreements ||
          lastSession.perspective) && (
          <section>
            <h2>Para retomar en el próximo encuentro</h2>
            {lastSession.carry && (
              <p>
                <b>Lo que el paciente quiere retomar:</b> {lastSession.carry}
              </p>
            )}
            {lastSession.agreements && (
              <p>
                <b>Acuerdos:</b> {lastSession.agreements}
              </p>
            )}
            {lastSession.perspective && (
              <p>
                <b>Perspectiva del paciente:</b> {lastSession.perspective}
              </p>
            )}
            <button className="link" onClick={() => navigate(7)}>
              Ver proceso terapéutico →
            </button>
          </section>
        )}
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

export function ArchiveConfirmation({
  patient,
  busy,
  labelledBy,
  describedBy,
}) {
  const { archive, close } = usePanel();
  return (
    <>
      <h2 id={labelledBy}>¿Archivar paciente?</h2>
      <p id={describedBy}>
        La ficha de <strong>{patient.name || patient.id}</strong> pasará a
        Archivados. Podés reactivarla desde Pacientes.
      </p>
      <div className="row actions">
        <button type="button" disabled={busy} onClick={close}>
          Cancelar
        </button>
        <button
          type="button"
          className="destructive"
          disabled={busy}
          aria-busy={busy}
          onClick={() => archive(patient)}
        >
          Archivar ficha
        </button>
      </div>
    </>
  );
}

export function PatientForm({ type }) {
  const {
    demo,
    followup,
    p,
    cases,
    api,
    add,
    update,
    go,
    close,
    saveDraft,
    open,
  } = usePanel();
  const create = type === "create",
    clinical = type === "clinical";
  const [pendingAction, lock] = useState(null),
    busy = pendingAction !== null,
    [error, warn] = useState(""),
    [draft, edit] = useState({});
  const buffer = create ? draft : p.buffers?.[type];
  const values = buffer || (clinical ? p.clinical : p) || {};

  const [errors, setErrors] = useState({});
  const matches = clinical
    ? []
    : identity.duplicateFields(cases, values, create ? undefined : p.id);
  const labels = { name: "nombre", email: "correo", phone: "teléfono" };
  const similar = matches.length
    ? "Posible duplicado. Hay coincidencias en " +
      matches.map((key) => labels[key]).join(", ") +
      ". Revisá las fichas antes de continuar."
    : "";
  function change(e) {
    const key = e.currentTarget.name;
    setErrors((prev) => ({ ...prev, [key]: undefined }));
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

    if (!clinical) {
      const issues = identity.identityErrors(fields);
      const form = e.currentTarget;
      if (form.elements.birth?.validity.badInput)
        issues.birth = "Completá la fecha de nacimiento o dejala vacía.";
      if (form.elements.email.validity.typeMismatch)
        issues.email = "Ingresá un correo válido, como nombre@ejemplo.com.";
      setErrors(issues);
      const first = Object.keys(issues)[0];
      if (first) return form.elements[first].focus();
    }
    if (create) Object.assign(fields, { phone: "", birth: "" });
    lock(note ? "note" : "save");
    try {
      if (!clinical) {
        const remote =
          fields.phone || fields.email
            ? await api.duplicates(fields, create ? undefined : p.id)
            : [];
        const keys = [...new Set([...matches, ...remote])];
        if (
          keys.some((key) => create || fields[key] !== p[key]) &&
          !window.confirm(
            "Posible duplicado. Hay coincidencias en " +
              keys.map((key) => labels[key]).join(", ") +
              ". Revisá las fichas antes de continuar. ¿Querés guardar de todos modos?",
          )
        )
          return;
      }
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
      toast.success(
        followup && paused
          ? "Datos guardados. Seguimiento pausado."
          : create
            ? "Ficha creada"
            : "Cambios guardados",
      );
    } catch {
      warn("No se pudo guardar. Revisá los datos y la conexión.");
    } finally {
      lock(null);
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
        aria-invalid={!!errors[name]}
        aria-describedby={errors[name] ? "issue-" + name : undefined}
        {...props}
      />
      {errors[name] && (
        <small role="alert" id={"issue-" + name}>
          {errors[name]}
        </small>
      )}
    </label>
  );
  const form = (
    <form noValidate onSubmit={save} className={clinical ? "clinical" : ""}>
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
          {field("name", "Nombre", "text", {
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
                max: identity.todayUY(),
              })}
            </div>
          )}
        </>
      )}
      {!clinical && (
        <p role="status" id="similar">
          {similar}
        </p>
      )}
      {create ? (
        <>
          <small>
            Usá datos ficticios. Crear la ficha no envía correos. Sin
            diagnóstico ni atención de urgencias.
          </small>
          <div className="row actions">
            <button
              aria-busy={pendingAction === "save"}
              disabled={busy}
              className="primary"
            >
              Crear ficha
            </button>
            <button
              aria-busy={pendingAction === "note"}
              disabled={busy}
              name="note"
            >
              Crear y escribir nota
            </button>
          </div>
          <p role="alert">{error}</p>
        </>
      ) : (
        <div className="row">
          <button className="primary" aria-busy={busy} disabled={busy}>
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
          ? "Contexto y antecedentes relevantes para comprender la consulta. Completá solo lo pertinente; lo que escribas en el último campo aparecerá en el resumen."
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
          onClick={() =>
            open("archive", {
              patient: p,
              labelledBy: "archive-title",
              describedBy: "archive-description",
            })
          }
        >
          Archivar paciente
        </button>
      )}
    </section>
  );
}

function Documents() {
  const { p, update, api, cloud } = usePanel(),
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
      toast.success("Documento adjuntado");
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
      <label className="upload" aria-busy={status === "Guardando…"}>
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
