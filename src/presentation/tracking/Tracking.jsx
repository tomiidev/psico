import { RoutineResponse } from "./RoutineResponse";
import { validationFeedback } from "../formValidation";
import { toast } from "../Notifications";
import { useEffect, useState, useRef } from "react";
import { usePanel, usePanelTracking, Title } from "../panel/context";
import {
  parseLocalDateTime,
  localDate,
  stamp,
  ymd,
} from "../../domain/calendar.mjs";
import { questions, options } from "../../domain/questions.mjs";
function Evaluation({ record: r, expanded = false }) {
  return (
    <details className="individualEvaluation" open={expanded}>
      <summary>
        <span>{stamp(r.at)}</span> <b>{r.total}/27</b>{" "}
        <span className="routineTag">
          {r.routine ? "Rutinas · " + r.routine.score + "%" : "Sin rutinas"}
        </span>
        <span className="evaluationAction">Ver respuestas</span>
      </summary>
      <h4>Respuestas PHQ-9</h4>
      {r.answers.map((a, j) => (
        <p key={j}>
          {j + 1}. {questions[j]} · <b>{options[a]}</b>
        </p>
      ))}
      <RoutineResponse record={r} />
    </details>
  );
}

function HistoryResponse({ patient, entry }) {
  const { api } = usePanel();
  const [history, setHistory] = useState(null);
  const [busy, setBusy] = useState(false);
  if (patient && !patient.loaded && !history)
    return (
      <button
        className="link"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            setHistory(await api.history(patient.id));
          } catch {
            toast.error("No se pudieron cargar las respuestas.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {entry.total}/27 · {stamp(entry.at)} · Ver respuestas
      </button>
    );
  const matches = (history ?? patient?.records)?.filter(
    (r) => r.at === entry.at && r.total === entry.total,
  );
  if (matches?.length === 1) return <Evaluation record={matches[0]} />;
  return (
    <span>
      {entry.total}/27 · {stamp(entry.at)}
    </span>
  );
}

export function Widget() {
  const { p, open, sync } = usePanel();
  const { tracking, trackingError } = usePanelTracking();
  const last = p.records?.at(-1);
  const plan = tracking.plans.find((x) => x.id === p.id);
  return (
    <section className="survey">
      <div className="surveyHeading">
        <h3>Evaluaciones PHQ-9</h3>
        {last && <small id="sync">{sync}</small>}
        <button
          aria-label="Nueva evaluación presencial (QR)"
          onClick={() => open("invite")}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M2 2h4v4H2zM10 2h4v4h-4zM2 10h4v4H2zM9 10h2v2h3v3M9 14h2M13 9h2" />
          </svg>
          Nueva evaluación (QR)
        </button>
      </div>
      <p className="surveyOverview">
        <span>
          <small>Última evaluación</small>
          {last ? (
            <>
              <span>{stamp(last.at)}</span>
              <b>{last.total}/27</b>
            </>
          ) : (
            <span>Sin respuestas registradas</span>
          )}
        </span>
        <span>
          <small>Próximo envío por correo</small>
          <span>
            {trackingError ? (
              "Sin conexión"
            ) : !plan ? (
              "Sin programación"
            ) : !plan.active ? (
              "Pausado"
            ) : plan.live !== +tracking.live ? (
              "Reconfirmar modo"
            ) : (
              <>
                {stamp(plan.due)}
                <small>
                  {" "}
                  Cada {plan.period} días{!tracking.live && " · Simulación"}
                </small>
              </>
            )}
          </span>
        </span>
      </p>
      <div className="surveyNote">
        <small>Hora de Uruguay</small>
        <small>Cada respuesta por QR genera una nueva evaluación.</small>
      </div>
      <div className="surveyHistory">
        {p.records
          ?.slice()
          .reverse()
          .map((r, i) => (
            <Evaluation
              key={r.key ?? r.at}
              record={r}
              expanded={!i && !!r.answers[8]}
            />
          ))}
      </div>
    </section>
  );
}
export function Invitation() {
  const { p, api, close } = usePanel(),
    [data, set] = useState(),
    [confirmed, confirm] = useState(null),
    initial = useRef(p.records?.at(-1)?.at),
    started = useRef(false);
  const last = p.records?.at(-1);
  const needsConfirmation =
    last &&
    ymd(last.at) === ymd(Date.now()) &&
    confirmed !== last.at &&
    data === undefined;
  useEffect(() => {
    if (needsConfirmation || started.current) return;
    started.current = true;
    api
      .invite(p.id)
      .then((data) => {
        set(data);
        toast.success("Enlace generado");
      })
      .catch(() => set(null));
  }, [api, p.id, needsConfirmation]);
  return (
    <>
      <Title>
        Nueva evaluación presencial · {p.name} · {p.id}
      </Title>
      {needsConfirmation ? (
        <>
          <p className="notice">
            <strong>Ya respondió hoy.</strong> Última evaluación del{" "}
            {stamp(last.at)} · {last.total}/27.
          </p>
          <p>
            Si vuelve a responder, se guardará otra evaluación. El nuevo QR
            invalidará cualquier QR pendiente. Los envíos por correo seguirán
            igual.
          </p>
          <div className="row">
            <button autoFocus onClick={close}>
              Cancelar
            </button>
            <button onClick={() => confirm(last.at)}>Generar otro QR</button>
          </div>
        </>
      ) : data === null ? (
        <p>Error de conexión. Volvé a generar el enlace.</p>
      ) : !data ? (
        <p className="loading" role="status">
          Creando enlace…
        </p>
      ) : (
        <>
          <p>
            {data.cloud || data.url.startsWith("https://")
              ? "Escaneá el código con el celular."
              : data.local
                ? "Solo disponible en esta computadora."
                : "Escaneá desde un celular en la misma Wi-Fi privada."}
          </p>
          <img
            style={{ display: "block", margin: "auto", maxWidth: "100%" }}
            alt="QR del formulario"
            src={data.qr}
          />
          <p>
            Un solo envío · Sin vencimiento. Generar otro QR invalida el
            anterior.
          </p>
          <a target="_blank" rel="noopener" href={data.url}>
            {data.url.startsWith("https://")
              ? "Abrir encuesta en línea ↗"
              : "Abrir encuesta local ↗"}
          </a>
          <p id="receipt">
            {initial.current !== p.records?.at(-1)?.at
              ? "✓ Respuestas recibidas"
              : "Esperando respuestas…"}
          </p>
          <small>
            Solo datos ficticios.{" "}
            {!data.cloud &&
              !data.url.startsWith("https://") &&
              "Red local sin cifrado."}{" "}
            No diagnostica ni atiende urgencias.
          </small>
        </>
      )}
    </>
  );
}
export function FollowUp() {
  const { p, open } = usePanel();
  const { tracking, trackingError } = usePanelTracking();
  const plan = tracking.plans.find((x) => x.id === p.id);
  return (
    <>
      <section>
        <div className="row">
          <h2>PHQ-9 por correo</h2>
          <button
            className="primary"
            onClick={() => open("configure", { id: p.id })}
          >
            {plan ? "Editar programación" : "Programar correo"}
          </button>
        </div>
        <small>
          {trackingError
            ? "Sin conexión"
            : tracking.live
              ? "Correo activo"
              : "Simulación · No salen correos"}
        </small>
      </section>
      <Widget />
      <section>
        <h3>Historial de correos y QR</h3>
        {!tracking.history.some((r) => r.id === p.id) && (
          <p>Sin envíos ni códigos QR.</p>
        )}
        {tracking.history
          .filter((r) => r.id === p.id)
          .map((r, i) => (
            <div key={i} className="invitationHistory">
              {stamp(r.created)} · {r.kind} · {r.state}
              {r.url && (
                <>
                  {" "}
                  ·{" "}
                  <a target="_blank" rel="noopener" href={r.url}>
                    Abrir formulario
                  </a>
                </>
              )}
              {r.at && <HistoryResponse patient={p} entry={r} />}
            </div>
          ))}
      </section>
    </>
  );
}
export function Tracking() {
  const { cases, go, filter, setFilter, open } = usePanel();
  const {
    tracking: { plans, history, live },
    trackingError,
  } = usePanelTracking();
  const [query, setQuery] = useState("");
  const byId = new Map(cases.map((c) => [c.id, c]));
  const plansById = new Map(plans.map((plan) => [plan.id, plan]));
  const latest = new Map();
  for (const entry of history) {
    if (!latest.has(entry.id)) latest.set(entry.id, entry);
  }
  const search = normalizeName(query.trim());
  const matches = (name) => normalizeName(name).includes(search);
  const patients = cases
    .filter((c) => !c.archived && matches(c.name))
    .map((c) => {
      const plan = plansById.get(c.id),
        recent = latest.get(c.id);
      const status =
        recent?.state || (plan?.active ? "Programado" : "Sin configurar");
      return { c, plan, recent, status };
    });
  const counts = new Map(
    [
      "Todos",
      "Programado",
      "Pendiente",
      "Respondido",
      "Sin respuesta",
      "Error de envío",
      "Sin configurar",
    ].map((label) => [label, 0]),
  );
  counts.set("Todos", patients.length);
  for (const { status } of patients)
    counts.set(status, (counts.get(status) ?? 0) + 1);
  const rows = patients.filter(
    ({ status }) => filter === "Todos" || status === filter,
  );
  const entries = history.filter((r) => matches(byId.get(r.id)?.name || r.id));
  return (
    <div className="followups">
      <div className="followHeading">
        <div>
          <h1>Seguimientos</h1>
          <small>PHQ-9 · Hora de Uruguay</small>
        </div>
        <input
          type="search"
          placeholder="Buscar paciente"
          aria-label="Buscar paciente en seguimientos"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div
        className="followMode"
        data-mode={trackingError ? "offline" : live ? "live" : "demo"}
        role="status"
      >
        <b>
          {trackingError
            ? "Sin conexión"
            : live
              ? "Correo habilitado"
              : "Simulación"}
        </b>
        <span>
          {trackingError
            ? "Mostrando la última información disponible."
            : live
              ? "Los envíos saldrán por correo."
              : "No salen correos. Abrí el formulario desde el historial para probar el recorrido."}
        </span>
      </div>
      <section>
        <h2>Pacientes</h2>
        <div
          className="followFilters"
          role="group"
          aria-label="Filtrar por estado"
        >
          {Array.from(counts, ([label, count]) => (
            <button
              key={label}
              aria-pressed={filter === label}
              onClick={() => setFilter(label)}
            >
              <span>{label}</span>
              <b>{count}</b>
            </button>
          ))}
        </div>
        {rows.length ? (
          <table
            className="followPatients"
            aria-label="Seguimientos por paciente"
          >
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Último envío</th>
                <th>Próximo envío</th>
                <th>Último PHQ-9</th>
                <th>Programación</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ c, plan, recent, status }) => {
                const last = c.recent?.at(-1),
                  prev = c.recent?.at(-2);
                const delta = prev ? last.total - prev.total : null;
                const next = !plan
                  ? "—"
                  : !plan.active
                    ? "Pausado"
                    : plan.live !== +live
                      ? "Reconfirmar modo"
                      : stamp(plan.due);
                return (
                  <tr key={c.id}>
                    <td>
                      <button className="link" onClick={() => go(c)}>
                        {c.name}
                      </button>
                    </td>
                    <td data-label="Último envío">
                      <span className="followState" data-state={status}>
                        {status}
                      </span>
                      {recent && (
                        <small>
                          {recent.kind} · {stamp(recent.created)}
                        </small>
                      )}
                    </td>
                    <td data-label="Próximo envío">
                      {next}
                      {plan && <small>Cada {plan.period} días</small>}
                    </td>
                    <td data-label="Último PHQ-9">
                      {last ? (
                        <>
                          <b>{last.total}</b> / 27{" "}
                          {delta !== null && (
                            <span className="followDelta">
                              Δ {delta > 0 ? "+" : ""}
                              {delta}
                            </span>
                          )}
                          <small>{stamp(last.at)}</small>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <button
                        className="followEdit"
                        onClick={() => open("configure", { id: c.id })}
                      >
                        {plan ? "Editar" : "Programar"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="followEmpty" role="status">
            Sin coincidencias para esta búsqueda y estado.
          </p>
        )}
        {rows.length > 0 && (
          <small className="followHint">
            Δ compara las dos últimas respuestas recibidas. El historial
            simulado inicial queda fuera del cálculo.
          </small>
        )}
      </section>
      <section>
        <div className="followHeading">
          <h2>Historial de envíos</h2>
          <small>
            {entries.length} {entries.length === 1 ? "registro" : "registros"}
          </small>
        </div>
        {entries.length ? (
          <table className="followHistory" aria-label="Historial de envíos">
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Fecha y canal</th>
                <th>Estado</th>
                <th>Formulario</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((r, i) => {
                const patient = byId.get(r.id);
                return (
                  <tr key={JSON.stringify([r.id, r.created, r.kind, i])}>
                    <td>{patient?.name || r.id}</td>
                    <td>
                      {stamp(r.created)}
                      <small>{r.kind}</small>
                    </td>
                    <td>
                      <span className="followState" data-state={r.state}>
                        {r.state}
                      </span>
                      {!!r.reminder && <small>Recordatorio {r.reminder}</small>}
                    </td>
                    <td>
                      {r.url ? (
                        <a href={r.url} target="_blank" rel="noopener">
                          Abrir formulario ↗
                        </a>
                      ) : r.at ? (
                        <HistoryResponse patient={patient} entry={r} />
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="followEmpty">
            {search
              ? "No hay envíos para esta búsqueda."
              : "Acá aparecerán los envíos programados y los QR generados."}
          </p>
        )}
      </section>
    </div>
  );
}

function normalizeName(name) {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function Configuration({ id }) {
  const { cloud, cases, api, update, close, refresh } = usePanel();
  const {
    tracking: { plans, live },
  } = usePanelTracking();
  const plan = plans.find((x) => x.id === id);
  const [contact, set] = useState(),
    [error, warn] = useState(""),
    [pendingAction, lock] = useState(null),
    busy = pendingAction !== null;
  useEffect(() => {
    api
      .contact(id)
      .then(set)
      .catch(() => set(null));
  }, [api, id]);
  async function submit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements,
      active = f.active.checked,
      now = e.nativeEvent.submitter?.name === "now",
      due = now ? Date.now() : parseLocalDateTime(f.due.value);
    const confirmLive = !!f.confirmLive?.checked;
    const contactConsent = !!f.contactConsent?.checked;
    if (e.nativeEvent.submitter?.name === "once") {
      if (!confirmLive) return warn("Confirmá el envío real a esta dirección.");
      if (!contactConsent)
        return warn(
          "Confirmá que el paciente autorizó el contacto por correo.",
        );
      if (busy) return;
      lock("once");
      try {
        const { state, reason } = await api.sendOnce({
          id,
          email: f.address.value.trim(),
          confirmLive,
          contactConsent,
        });
        refresh();
        if (state === "Pendiente") {
          close();
          toast.success(
            "Resend aceptó el correo. No se programaron más envíos.",
          );
          return;
        }
        if (state === "Error de envío") {
          lock(null);
          return warn(
            reason ||
              "Resend rechazó el envío. Revisá el remitente y el destino.",
          );
        }
      } catch {
        refresh();
      }
      return warn(
        "Envío sin confirmar. Revisá el historial y Resend antes de repetirlo.",
      );
    }
    if (
      (now && !active) ||
      (active && !now && due < Date.now()) ||
      (active && live && !contactConsent) ||
      (active && live && !confirmLive)
    )
      return warn(
        "Verificá la fecha futura y confirmá la autorización del paciente y el envío.",
      );
    lock(now ? "now" : "save");
    const email = f.address.value.trim();
    try {
      await api.plan({
        id,
        email,
        period: +f.period.value,
        remind: f.remind.checked,
        contactConsent,
        active,
        due,
        confirmLive,
      });
      update(id, (c) => ({
        email,
        buffers: c.buffers?.personal
          ? { ...c.buffers, personal: { ...c.buffers.personal, email } }
          : c.buffers,
      }));
      close();
      refresh();
      toast.success(
        now
          ? "Envío solicitado y seguimiento programado"
          : active
            ? "Seguimiento programado"
            : "Seguimiento pausado",
      );
    } catch {
      warn("No se pudo guardar. Revisá la dirección y la conexión.");
      lock(null);
    }
  }
  return (
    <>
      <Title>
        Seguimiento · {cases.find((c) => c.id === id).name} · {id}
      </Title>
      {!contact ? (
        contact === null ? (
          "No se pudo abrir la configuración."
        ) : (
          <span className="loading" role="status">
            Cargando…
          </span>
        )
      ) : (
        <form id="planForm" onSubmit={submit} {...validationFeedback(warn)}>
          <label>
            Correo de destino
            <input
              required
              type="email"
              id="address"
              autoComplete="off"
              placeholder="nombre@ejemplo.com"
              defaultValue={contact.email}
            />
          </label>
          <div className="row">
            <label>
              Próximo envío · Uruguay
              <input
                id="due"
                required
                type="datetime-local"
                defaultValue={localDate(plan?.due || Date.now() + 3600000)}
              />
            </label>
            <label>
              Frecuencia
              <br />
              <select id="period" defaultValue={plan?.period ?? 14}>
                {[7, 14, 28].map((n) => (
                  <option key={n} value={n}>
                    Cada {n} días
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              id="remind"
              defaultChecked={plan?.remind !== 0}
            />{" "}
            Recordar a partir de las 24 h si sigue pendiente
          </label>
          <label>
            <input
              type="checkbox"
              id="contactConsent"
              defaultChecked={
                plan?.contactConsent === 1 || plan?.contactConsent === true
              }
            />{" "}
            El paciente autorizó recibir estos avisos por correo
          </label>
          <label>
            <input
              type="checkbox"
              id="active"
              defaultChecked={plan?.active !== 0}
            />{" "}
            Programación activa
          </label>
          <p>
            El enlace vence a las 72 h. Pausar cancela los enlaces de correo
            pendientes.{" "}
            {cloud
              ? "Los envíos programados se procesan en la primera ejecución diaria disponible después de la hora elegida. Enviar ahora es inmediato."
              : "El servidor debe permanecer encendido."}
          </p>
          {live ? (
            <label>
              <input type="checkbox" id="confirmLive" /> Confirmo el envío real
              a esta dirección
            </label>
          ) : (
            <p>Modo simulación · Usá un correo ficticio.</p>
          )}
          <p role="alert" id="error">
            {error}
          </p>
          {cloud && live && (
            <div>
              <button
                name="once"
                disabled={busy}
                aria-busy={pendingAction === "once"}
              >
                Enviar una sola vez
              </button>
              <small>
                Sin recordatorios. Conserva la programación y reemplaza el
                correo único anterior.
              </small>
            </div>
          )}
          <div className="row">
            <button
              aria-busy={pendingAction === "save"}
              disabled={busy}
              className="primary"
            >
              Guardar
            </button>
            <button
              aria-busy={pendingAction === "now"}
              disabled={busy}
              name="now"
            >
              Enviar ahora y programar
            </button>
          </div>
        </form>
      )}
      <small>Demo sin diagnóstico ni atención de urgencias.</small>
    </>
  );
}
