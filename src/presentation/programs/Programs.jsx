import { useEffect, useMemo, useRef, useState } from "react";
import { Title, usePanel, usePanelTracking } from "../panel/context";
import { toast } from "../Notifications";
import { stamp } from "../../domain/calendar.mjs";

const approaches = [
  "Todos",
  "TCC",
  "Psicoanálisis",
  "ACT",
  "Sistémica",
  "Mindfulness",
  "Integrativo",
  "Personalizado",
];
const blank = () => ({
  name: "",
  approach: "TCC",
  category: "General",
  duration: "A acordar",
  reviewer: "",
  description: "",
  activities: [""],
  questions: [""],
});

export function Programs() {
  const { cases, api, refresh, open } = usePanel();
  const { tracking, trackingError } = usePanelTracking();
  const templates = tracking.programs ?? [],
    assignments = tracking.assignments ?? [];
  const [filter, setFilter] = useState("Todos"),
    [query, setQuery] = useState(""),
    [active, setActive] = useState(null),
    [tab, setTab] = useState("library");
  const [draft, setDraft] = useState(blank),
    [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false);
  const normalized = query.trim().toLocaleLowerCase("es-UY");
  const visible = useMemo(
    () =>
      templates.filter(
        (t) =>
          (filter === "Todos" || t.approach === filter) &&
          (!normalized ||
            `${t.name} ${t.description} ${t.category} ${t.approach}`
              .toLocaleLowerCase("es-UY")
              .includes(normalized)),
      ),
    [templates, filter, normalized],
  );
  const library = visible.filter((t) => t.source === "library"),
    mine = visible.filter((t) => t.source !== "library");
  function field(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }
  function updateList(key, index, value) {
    field(
      key,
      draft[key].map((x, i) => (i === index ? value : x)),
    );
  }
  function create() {
    setDraft(blank());
    setEditing(true);
    setActive(null);
    setTab("mine");
  }
  function adapt(item) {
    setDraft({
      ...item,
      id: undefined,
      source: undefined,
      name: `${item.name} · adaptación`,
      activities: [...item.activities],
      questions: [...item.questions],
    });
    setEditing(true);
    setActive(null);
    setTab("mine");
  }
  function edit(item) {
    setDraft({
      ...item,
      activities: [...item.activities],
      questions: [...item.questions],
    });
    setEditing(true);
    setActive(null);
    setTab("mine");
  }
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.saveProgram(draft);
      setDraft(blank());
      setEditing(false);
      refresh();
      toast.success("Plantilla guardada en Mis programas");
    } catch {
      toast.error("No se pudo guardar la plantilla.");
    } finally {
      setBusy(false);
    }
  }
  const patientName = (id) => cases.find((c) => c.id === id)?.name || id;
  return (
    <main className="programs followups">
      <header className="programHero">
        <div>
          <span className="eyebrow">TRABAJO ENTRE SESIONES</span>
          <h1>Programas</h1>
          <p>
            Elegí una propuesta, adaptala al proceso terapéutico y revisá las
            respuestas junto a la ficha.
          </p>
        </div>
        <button className="primary" onClick={create}>
          ＋ Crear programa
        </button>
      </header>
      {trackingError && (
        <div className="followMode" role="status">
          Sin conexión. La información puede estar desactualizada.
        </div>
      )}
      {!tracking.programLive && (
        <p className="programNotice">
          {tracking.programSendEnabled
            ? "Resend está activado, pero falta una parte de la configuración. Revisá RESEND_API_KEY, SMTP_FROM y PULSO_URL."
            : "Modo simulación: los envíos no salen por correo. Podés abrir el enlace de prueba desde Asignaciones y resultados."}
        </p>
      )}
      <div
        className="programTabs"
        role="tablist"
        aria-label="Secciones de programas"
      >
        <button
          id="program-tab-library"
          role="tab"
          aria-controls="program-panel"
          aria-selected={tab === "library"}
          onClick={() => {
            setTab("library");
            setActive(null);
          }}
        >
          Biblioteca{" "}
          <b>{templates.filter((t) => t.source === "library").length}</b>
        </button>
        <button
          id="program-tab-mine"
          role="tab"
          aria-controls="program-panel"
          aria-selected={tab === "mine"}
          onClick={() => {
            setTab("mine");
            setActive(null);
          }}
        >
          Mis programas{" "}
          <b>{templates.filter((t) => t.source !== "library").length}</b>
        </button>
        <button
          id="program-tab-results"
          role="tab"
          aria-controls="program-panel"
          aria-selected={tab === "results"}
          onClick={() => {
            setTab("results");
            setActive(null);
          }}
        >
          Asignaciones y resultados <b>{assignments.length}</b>
        </button>
      </div>
      {tab !== "results" ? (
        <section
          className="programLibrary"
          id="program-panel"
          role="tabpanel"
          aria-labelledby={`program-tab-${tab}`}
        >
          <div className="programSectionHeading">
            <div>
              <span className="eyebrow">
                {tab === "library" ? "BIBLIOTECA" : "TUS PLANTILLAS"}
              </span>
              <h2>
                {tab === "library" ? "Explorar propuestas" : "Mis programas"}
              </h2>
              <p>
                {tab === "library"
                  ? "Revisá una propuesta y adaptala al proceso."
                  : "Plantillas propias y adaptaciones que podés reutilizar."}
              </p>
            </div>
            <input
              type="search"
              aria-label="Buscar programas"
              placeholder="Buscar por tema o actividad"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div
            className="programFilters"
            role="group"
            aria-label="Filtrar por enfoque"
          >
            {approaches.map((item) => (
              <button
                key={item}
                aria-pressed={filter === item}
                onClick={() => setFilter(item)}
              >
                {item}
              </button>
            ))}
          </div>
          {active && (
            <article className="programDetail">
              <button
                className="programClose"
                onClick={() => setActive(null)}
                aria-label="Cerrar detalle"
              >
                ×
              </button>
              <span className="programTag">
                {active.approach} · {active.category}
              </span>
              <h2>{active.name}</h2>
              <p>{active.description}</p>
              {active.reviewer && (
                <small className="programReviewer">
                  Autoría / revisión: {active.reviewer}
                </small>
              )}
              <div className="programDetailColumns">
                <div>
                  <h3>Actividades</h3>
                  <ol>
                    {active.activities.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ol>
                </div>
                <div>
                  <h3>Preguntas</h3>
                  <ol>
                    {active.questions.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ol>
                </div>
              </div>
              <div className="row">
                {active.source === "library" ? (
                  <button className="primary" onClick={() => adapt(active)}>
                    Usar como base y adaptar
                  </button>
                ) : (
                  <button onClick={() => edit(active)}>
                    Editar mi programa
                  </button>
                )}
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => open("programAssign", { program: active })}
                >
                  Asignar a un paciente
                </button>
              </div>
            </article>
          )}
          {visible.filter((t) =>
            tab === "library" ? t.source === "library" : t.source !== "library",
          ).length ? (
            <ProgramGrid
              title={tab === "library" ? "Plantillas base" : "Mis programas"}
              subtitle={
                tab === "library"
                  ? "Material inicial de referencia. Revisá su contenido y ajustalo antes de compartir."
                  : "Tus plantillas y adaptaciones guardadas."
              }
              items={visible.filter((t) =>
                tab === "library"
                  ? t.source === "library"
                  : t.source !== "library",
              )}
              onOpen={setActive}
              onEdit={tab === "mine" ? edit : undefined}
            />
          ) : (
            <div className="programEmpty">
              <h3>
                {query || filter !== "Todos"
                  ? "No encontramos programas"
                  : tab === "library"
                    ? "No hay plantillas base"
                    : "Todavía no guardaste programas"}
              </h3>
              <p>
                {tab === "mine"
                  ? "Adaptá una propuesta de la Biblioteca o creá un programa nuevo."
                  : "Probá otro enfoque o término de búsqueda."}
              </p>
              {tab === "mine" && (
                <button className="primary" onClick={create}>
                  Crear programa
                </button>
              )}
            </div>
          )}
          {editing && (
            <section className="programEditor">
              <div className="row">
                <div>
                  <span className="eyebrow">CONSTRUCTOR</span>
                  <h2>{draft.id ? "Editar programa" : "Nuevo programa"}</h2>
                </div>
                <button type="button" onClick={() => setEditing(false)}>
                  Cerrar
                </button>
              </div>
              <form className="programBuilder" onSubmit={save}>
                <div className="programEditorGrid">
                  <label>
                    Nombre
                    <input
                      required
                      maxLength="100"
                      value={draft.name}
                      onChange={(e) => field("name", e.target.value)}
                      placeholder="Ej. Actividades con sentido"
                    />
                  </label>
                  <label>
                    Enfoque
                    <select
                      value={draft.approach}
                      onChange={(e) => field("approach", e.target.value)}
                    >
                      {approaches
                        .filter((x) => x !== "Todos")
                        .map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Área de trabajo
                    <input
                      maxLength="80"
                      value={draft.category}
                      onChange={(e) => field("category", e.target.value)}
                      placeholder="Emociones, vínculos, rutina…"
                    />
                  </label>
                  <label>
                    Duración orientativa
                    <input
                      maxLength="40"
                      value={draft.duration}
                      onChange={(e) => field("duration", e.target.value)}
                      placeholder="A acordar"
                    />
                  </label>
                  <label>
                    Autoría o revisión profesional
                    <input
                      maxLength="120"
                      value={draft.reviewer || ""}
                      onChange={(e) => field("reviewer", e.target.value)}
                      placeholder="Nombre, rol o equipo que revisó el material"
                    />
                  </label>
                </div>
                <label>
                  Propósito e indicaciones para el paciente
                  <textarea
                    maxLength="1200"
                    rows="3"
                    value={draft.description}
                    onChange={(e) => field("description", e.target.value)}
                  />
                </label>
                <fieldset>
                  <legend>Actividades</legend>
                  <p>Consignas concretas que el paciente verá en su enlace.</p>
                  {draft.activities.map((item, i) => (
                    <div className="programField" key={i}>
                      <span>{i + 1}</span>
                      <textarea
                        required
                        maxLength="500"
                        rows="2"
                        value={item}
                        onChange={(e) =>
                          updateList("activities", i, e.target.value)
                        }
                        placeholder="Describí una actividad"
                      />
                      {draft.activities.length > 1 && (
                        <button
                          type="button"
                          aria-label="Quitar actividad"
                          onClick={() =>
                            field(
                              "activities",
                              draft.activities.filter((_, j) => i !== j),
                            )
                          }
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                  ))}
                  {draft.activities.length < 20 && (
                    <button
                      type="button"
                      className="softButton"
                      onClick={() =>
                        field("activities", [...draft.activities, ""])
                      }
                    >
                      ＋ Agregar actividad
                    </button>
                  )}
                </fieldset>
                <fieldset>
                  <legend>Preguntas para revisar el proceso</legend>
                  <p>Las respuestas se mostrarán en la ficha del paciente.</p>
                  {draft.questions.map((item, i) => (
                    <div className="programField" key={i}>
                      <span>{i + 1}</span>
                      <textarea
                        required
                        maxLength="300"
                        rows="2"
                        value={item}
                        onChange={(e) =>
                          updateList("questions", i, e.target.value)
                        }
                        placeholder="¿Qué querés explorar con el paciente?"
                      />
                      {draft.questions.length > 1 && (
                        <button
                          type="button"
                          aria-label="Quitar pregunta"
                          onClick={() =>
                            field(
                              "questions",
                              draft.questions.filter((_, j) => i !== j),
                            )
                          }
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                  ))}
                  {draft.questions.length < 30 && (
                    <button
                      type="button"
                      className="softButton"
                      onClick={() =>
                        field("questions", [...draft.questions, ""])
                      }
                    >
                      ＋ Agregar pregunta
                    </button>
                  )}
                </fieldset>
                <div className="row">
                  <small>
                    Plantilla editable. Revisá su pertinencia y acordá las
                    consignas en sesión.
                  </small>
                  <button className="primary" disabled={busy}>
                    {busy ? "Guardando…" : "Guardar en Mis programas"}
                  </button>
                </div>
              </form>
            </section>
          )}
        </section>
      ) : (
        <section
          className="programResultsSection"
          id="program-panel"
          role="tabpanel"
          aria-labelledby="program-tab-results"
        >
          <div className="programSectionHeading">
            <div>
              <span className="eyebrow">SEGUIMIENTO</span>
              <h2>Asignaciones y respuestas</h2>
              <p>Estados y respuestas organizados por paciente.</p>
            </div>
          </div>
          {assignments.length ? (
            <div className="programResults">
              {assignments.map((a) => (
                <article key={a.token}>
                  <div className="programResultTop">
                    <span className="portrait">
                      {patientName(a.id).slice(0, 1)}
                    </span>
                    <div>
                      <b>{patientName(a.id)}</b>
                      <small>
                        {a.payload.name} · {stamp(a.at)}
                      </small>
                    </div>
                    <span
                      className={`programStatus ${a.answeredAt ? "answered" : ""}`}
                    >
                      {a.answeredAt ? "Respondido" : a.state || "Pendiente"}
                    </span>
                  </div>
                  {a.answeredAt ? (
                    <div className="programResultAnswers">
                      {a.payload.questions.map((q, i) => (
                        <p key={i}>
                          <b>{q}</b>
                          <span>{a.answers?.[i]}</span>
                        </p>
                      ))}
                    </div>
                  ) : (
                    a.url && (
                      <a href={a.url} target="_blank" rel="noreferrer">
                        Abrir enlace de simulación ↗
                      </a>
                    )
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="programEmpty">
              <h3>Aún no hay asignaciones</h3>
              <p>
                Elegí una plantilla en Biblioteca o Mis programas para enviarla
                a un paciente.
              </p>
              <button onClick={() => setTab("library")}>
                Ir a la biblioteca
              </button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

function ProgramGrid({ title, subtitle, items, onOpen, onEdit }) {
  return (
    <div className="programGroup">
      <div>
        <h3>{title}</h3>
        <p>{subtitle}</p>
      </div>
      <div className="programCards">
        {items.map((t) => (
          <article key={t.id} className="programCard">
            <span className="programTag">{t.approach}</span>
            <h3>{t.name}</h3>
            <p>{t.description}</p>
            {t.reviewer && (
              <small className="programReviewer">{t.reviewer}</small>
            )}
            <div className="programMeta">
              <span>{t.category}</span>
              <span>{t.activities.length} actividades</span>
              <span>{t.questions.length} preguntas</span>
            </div>
            <div className="row">
              <button onClick={() => onOpen(t)}>Ver propuesta</button>
              {onEdit && (
                <button className="link" onClick={() => onEdit(t)}>
                  Editar
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function PatientPrograms({ patient }) {
  const { open } = usePanel();
  const { tracking } = usePanelTracking();
  const templates = tracking.programs ?? [];
  const assignments = (tracking.assignments ?? []).filter(
    (a) => a.id === patient.id,
  );
  const [programId, setProgramId] = useState(templates[0]?.id || "");
  const chosenProgram =
    templates.find((item) => item.id === programId) || templates[0];
  return (
    <section className="patientPrograms">
      <div className="programSectionHeading">
        <div>
          <span className="eyebrow">UN PASO A LA VEZ</span>
          <h2>Programas</h2>
          <p>
            Propuestas para acompañar el proceso de {patient.name} entre
            sesiones.
          </p>
        </div>
      </div>
      {templates.length ? (
        <div className="patientProgramComposer">
          <div className="patientProgramAssign">
            <label>
              <span>Elegí una propuesta</span>
              <select
                value={chosenProgram?.id || ""}
                onChange={(event) => setProgramId(event.target.value)}
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.approach}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="primary"
              onClick={() => {
                if (chosenProgram)
                  open("programAssign", { program: chosenProgram, patient });
              }}
              disabled={!chosenProgram}
            >
              Preparar envío <span aria-hidden="true">→</span>
            </button>
          </div>
          <p className="patientProgramHint">
            Podés revisar el contenido y el contacto antes de enviarla.
          </p>
        </div>
      ) : (
        <div className="programEmpty">
          <h3>Todavía no hay propuestas para elegir</h3>
          <p>
            Cuando guardes una plantilla en Programas, vas a poder asignarla
            desde acá.
          </p>
        </div>
      )}
      {assignments.length ? (
        <div className="programResults">
          {assignments.map((a) => (
            <article key={a.token}>
              <div className="programResultTop">
                <div>
                  <span className="programTag">
                    {a.payload.approach || "Personalizado"} ·{" "}
                    {a.payload.category || "Programa"}
                  </span>
                  <h3>{a.payload.name}</h3>
                  <small>Asignado {stamp(a.at)}</small>
                </div>
                <span
                  className={`programStatus ${a.answeredAt ? "answered" : ""}`}
                >
                  {a.answeredAt
                    ? `Respondido ${stamp(a.answeredAt)}`
                    : "Por completar"}
                </span>
              </div>
              {a.payload.activities?.length > 0 && (
                <details>
                  <summary>
                    Ver las {a.payload.activities.length} actividades
                  </summary>
                  <ol>
                    {a.payload.activities.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ol>
                </details>
              )}
              {a.answeredAt ? (
                <div className="programResultAnswers">
                  {a.payload.questions.map((q, i) => (
                    <p key={i}>
                      <b>{q}</b>
                      <span>{a.answers?.[i]}</span>
                    </p>
                  ))}
                </div>
              ) : (
                a.url && (
                  <a href={a.url} target="_blank" rel="noreferrer">
                    Abrir enlace de simulación ↗
                  </a>
                )
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="programEmpty">
          <h3>Sin programas asignados</h3>
          <p>
            Elegí una plantilla para enviar actividades y revisar el proceso en
            la próxima sesión.
          </p>
        </div>
      )}
    </section>
  );
}

export function ProgramAssignment({ program, patient: initialPatient }) {
  const { api, cases, refresh, close } = usePanel();
  const { tracking } = usePanelTracking();
  const [query, setQuery] = useState("");
  const [directory, setDirectory] = useState({
    patients: [],
    page: 0,
    pages: 1,
    loading: false,
    error: false,
    attempt: 0,
  });
  const {
    patients,
    page,
    pages,
    loading,
    error: loadError,
    attempt,
  } = directory;
  const [recipient, setRecipient] = useState({
    selected: initialPatient || null,
    email: initialPatient?.email || "",
    emailSaved: !!initialPatient?.email,
    busy: false,
  });
  const { selected, email, emailSaved, busy: contactBusy } = recipient;
  const [saving, setSaving] = useState(false);
  const [contactConsent, setContactConsent] = useState(false);
  const pageLock = useRef(false);
  const contactRequest = useRef(0);
  const casesRef = useRef(cases);
  casesRef.current = cases;

  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      async () => {
        setDirectory((current) => ({
          ...current,
          loading: true,
          error: false,
          page: 0,
          pages: 1,
          patients: [],
        }));
        try {
          const result = await api.patientPage({ group: 0, query, page: 1 });
          if (!active) return;
          setDirectory((current) => ({
            ...current,
            patients: result.ids
              .map((id) => casesRef.current.find((item) => item.id === id))
              .filter(Boolean),
            page: result.page,
            pages: result.pages,
            loading: false,
          }));
        } catch {
          if (active)
            setDirectory((current) => ({
              ...current,
              error: true,
              loading: false,
            }));
        }
      },
      query ? 180 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, query, attempt]);

  async function loadNext() {
    if (loading || loadError || page >= pages || pageLock.current) return;
    pageLock.current = true;
    setDirectory((current) => ({ ...current, loading: true, error: false }));
    try {
      const nextPage = page + 1;
      const result = await api.patientPage({
        group: 0,
        query,
        page: nextPage,
      });
      const next = result.ids
        .map((id) => casesRef.current.find((item) => item.id === id))
        .filter(Boolean);
      setDirectory((current) => {
        const seen = new Set(current.patients.map((item) => item.id));
        return {
          ...current,
          patients: [
            ...current.patients,
            ...next.filter((item) => !seen.has(item.id)),
          ],
          page: result.page,
          pages: result.pages,
          loading: false,
        };
      });
    } catch {
      setDirectory((current) => ({
        ...current,
        error: true,
        loading: false,
      }));
    } finally {
      pageLock.current = false;
    }
  }

  async function choose(patient) {
    const requestId = ++contactRequest.current;
    setRecipient({
      selected: patient,
      email: patient.email || "",
      emailSaved: !!patient.email,
      busy: true,
    });
    try {
      const detail = await api.detail(patient.id);
      if (contactRequest.current !== requestId) return;
      setRecipient((current) => ({
        ...current,
        email: detail.email || "",
        emailSaved: !!detail.email,
      }));
    } catch {
      if (contactRequest.current === requestId) {
        setRecipient((current) => ({
          ...current,
          email: patient.email || "",
          emailSaved: !!patient.email,
        }));
      }
    } finally {
      if (contactRequest.current === requestId)
        setRecipient((current) => ({ ...current, busy: false }));
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!selected) return;
    if (tracking.programLive && !contactConsent) {
      toast.error(
        "Confirmá que el paciente autorizó recibir el programa por correo.",
      );
      return;
    }
    setSaving(true);
    try {
      const result = await api.assignProgram(
        selected.id,
        program.id,
        email,
        contactConsent,
      );
      if (result.state === "Error de envío") {
        toast.error(
          result.reason ||
            "Resend no aceptó el envío. Revisá su configuración y actividad.",
        );
        return;
      }
      toast.success(
        tracking.programLive
          ? "Resend aceptó el envío. La entrega puede demorar; revisá Spam o la actividad en Resend."
          : "Invitación de simulación creada",
      );
      refresh();
      close();
    } catch {
      toast.error(
        "No se pudo asignar el programa. Revisá el email e intentá otra vez.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Title>Asignar programa</Title>
      <p className="programModalIntro">
        <b>{program.name}</b> · {program.approach}. Elegí un paciente y confirmá
        el correo para este envío.
      </p>
      <label className="programSearchLabel">
        Buscar paciente
        <input
          name="name"
          type="search"
          placeholder="Nombre o código…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div
        className="programPatientList"
        role="listbox"
        aria-label="Pacientes activos"
        aria-busy={loading}
        onScroll={(event) => {
          const node = event.currentTarget;
          if (node.scrollHeight - node.scrollTop - node.clientHeight < 48)
            loadNext();
        }}
      >
        {patients.map((patient) => (
          <button
            type="button"
            role="option"
            aria-selected={selected?.id === patient.id}
            className={selected?.id === patient.id ? "chosen" : ""}
            key={patient.id}
            onClick={() => choose(patient)}
          >
            <span className="programPatientName">
              {patient.name || patient.id}
            </span>
            <small>{patient.id}</small>
            {selected?.id === patient.id && <b aria-hidden="true">✓</b>}
          </button>
        ))}
        {loading && (
          <span className="programListStatus" role="status">
            Cargando pacientes…
          </span>
        )}
        {loadError && (
          <button
            type="button"
            className="programListStatus"
            onClick={() =>
              setDirectory((current) => ({
                ...current,
                attempt: current.attempt + 1,
              }))
            }
          >
            No se pudo cargar. Reintentar
          </button>
        )}
        {!loading && !loadError && !patients.length && (
          <span className="programListStatus">
            No hay pacientes para mostrar.
          </span>
        )}
      </div>
      {page < pages && !loading && !loadError && (
        <button type="button" className="programLoadMore" onClick={loadNext}>
          Cargar los próximos 10 pacientes
        </button>
      )}
      <form className="programModalForm" onSubmit={submit}>
        <label>
          Email para enviar
          <input
            type="email"
            required
            maxLength="254"
            value={email}
            disabled={!selected || contactBusy}
            onChange={(event) =>
              setRecipient((current) => ({
                ...current,
                email: event.target.value,
              }))
            }
            placeholder={contactBusy ? "Cargando email…" : "nombre@correo.com"}
          />
        </label>
        <label className="programConsent">
          <input
            type="checkbox"
            checked={contactConsent}
            onChange={(event) => setContactConsent(event.target.checked)}
          />{" "}
          El paciente autorizó recibir este programa por correo
        </label>
        <small>
          {contactBusy
            ? "Buscando el correo guardado en la ficha…"
            : emailSaved
              ? "Correo precargado desde la ficha. Podés cambiarlo para este envío."
              : selected
                ? "La ficha no tiene correo guardado. Escribí el destino para este envío."
                : "Seleccioná un paciente para continuar."}
        </small>
        <div className="row programModalActions">
          <button type="button" onClick={close} disabled={saving}>
            Cancelar
          </button>
          <button
            className="primary"
            disabled={
              !selected ||
              !email.trim() ||
              contactBusy ||
              saving ||
              (tracking.programLive && !contactConsent)
            }
          >
            {saving ? "Enviando…" : "Enviar programa"}
          </button>
        </div>
      </form>
    </>
  );
}
