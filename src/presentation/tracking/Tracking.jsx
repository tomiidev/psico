import { validationFeedback } from "../formValidation";
import { toast } from "../Notifications";
import { useEffect, useState, useRef } from "react";
import { usePanel, Title } from "../panel/context";
import { localDate, stamp } from "../../domain/calendar.mjs";
import { questions, options } from "../../domain/questions.mjs";
export function Widget() {
  const { p, open, sync } = usePanel();
  return (
    <section className="survey">
      <div className="row">
        <div>
          <h3>PHQ-9 · Formulario móvil</h3>
          <small id="sync">{sync}</small>
        </div>
        <button onClick={() => open("invite")}>Generar QR</button>
      </div>
      {p.records
        ?.slice()
        .reverse()
        .map((r, i) => (
          <details key={r.at} open={!i && !!r.answers[8]}>
            <summary>
              {new Date(r.at).toLocaleString("es-UY")} · {r.total}/27 · Ver
              respuestas
            </summary>
            {r.answers.map((a, j) => (
              <p key={j}>
                {j + 1}. {questions[j]} · <b>{options[a]}</b>
              </p>
            ))}
          </details>
        ))}
    </section>
  );
}
export function Invitation() {
  const { p, api } = usePanel(),
    [data, set] = useState(),
    initial = useRef(p.records?.at(-1)?.at),
    started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api
      .invite(p.id)
      .then((data) => {
        set(data);
        toast.success("Enlace generado");
      })
      .catch(() => set(null));
  }, [api, p.id]);
  return (
    <>
      <Title>
        Formulario móvil · {p.name} · {p.id}
      </Title>
      {data === null ? (
        <p>Error de conexión. Volvé a generar el enlace.</p>
      ) : !data ? (
        <p className="loading" role="status">
          Creando enlace…
        </p>
      ) : (
        <>
          <p>
            {data.cloud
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
            Probar en esta computadora ↗
          </a>
          <p id="receipt">
            {initial.current !== p.records?.at(-1)?.at
              ? "✓ Respuestas recibidas"
              : "Esperando respuestas…"}
          </p>
          <small>
            Solo datos ficticios. {!data.cloud && "Red local sin cifrado."} No
            diagnostica ni atiende urgencias.
          </small>
        </>
      )}
    </>
  );
}
export function FollowUp() {
  const { p, tracking, trackingError, open } = usePanel(),
    plan = tracking.plans.find((x) => x.id === p.id);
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
        <p>
          {plan
            ? plan.active
              ? plan.live === +tracking.live
                ? "Próximo envío " +
                  stamp(plan.due) +
                  " · Cada " +
                  plan.period +
                  " días"
                : "Reconfirmar modo"
              : "Envíos pausados"
            : "Sin programación"}
        </p>
        <small>
          {trackingError
            ? "Sin conexión"
            : tracking.live
              ? "Correo activo"
              : "Simulación · No salen correos"}
        </small>
        {tracking.history
          .filter((r) => r.id === p.id)
          .map((r, i) => (
            <p key={i}>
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
            </p>
          ))}
      </section>
      <Widget />
    </>
  );
}
export function Tracking() {
  const {
    tracking: { plans, history, live },
    cases,
    go,
    filter,
    setFilter,
    open,
    trackingError,
  } = usePanel();
  const rows = cases
    .filter((c) => !c.archived)
    .map((c) => {
      const plan = plans.find((x) => x.id === c.id),
        recent = history.find((x) => x.id === c.id);
      const last = c.records?.at(-1),
        prev = c.records?.at(-2),
        delta = prev ? last.total - prev.total : null;
      const status =
        recent?.state || (plan?.active ? "Programado" : "Sin configurar");
      const next = !plan
        ? "—"
        : !plan.active
          ? "Pausado"
          : plan.live !== +live
            ? "Reconfirmar modo"
            : stamp(plan.due);
      if (filter !== "Todos" && filter !== status) return null;
      return (
        <tr key={c.id}>
          <td>
            <button className="link" onClick={() => go(c)}>
              {c.name}
            </button>
          </td>
          <td>
            <span className="badge">{status}</span>
            <br />
            <small>
              {recent && recent.kind + " · " + stamp(recent.created)}
            </small>
          </td>
          <td>
            {next}
            <br />
            <small>{plan && "Cada " + plan.period + " días"}</small>
          </td>
          <td>
            {last ? (
              <>
                <b>{last.total}</b> / 27
                {delta !== null && " · " + (delta > 0 ? "+" : "") + delta}
                <br />
                <small>{stamp(last.at)}</small>
              </>
            ) : (
              "—"
            )}
          </td>
          <td>
            <button onClick={() => open("configure", { id: c.id })}>
              {plan ? "Editar" : "Programar"}
            </button>
          </td>
        </tr>
      );
    })
    .filter(Boolean);
  return (
    <>
      <div className="row">
        <h1>Seguimientos</h1>
        <small>PHQ-9 · Hora de Uruguay</small>
      </div>
      <p className="notice">
        {trackingError
          ? "Sin conexión. Mostrando la última información disponible."
          : live
            ? "Correo habilitado · Los envíos saldrán por correo."
            : "Simulación · No salen correos. Abrí el formulario desde el historial para probar el recorrido."}
      </p>
      <section>
        <div className="row">
          <h2>Pacientes</h2>
          <select
            aria-label="Filtrar por estado"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {[
              "Todos",
              "Programado",
              "Pendiente",
              "Respondido",
              "Sin respuesta",
              "Error de envío",
              "Sin configurar",
            ].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </div>
        <div className="scroll">
          <table>
            <tbody>
              <tr>
                <th>Paciente</th>
                <th>Último envío</th>
                <th>Próximo envío</th>
                <th>Último PHQ-9 · Δ</th>
                <th></th>
              </tr>
              {rows.length ? (
                rows
              ) : (
                <tr>
                  <td colSpan="5">Sin coincidencias</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <small>
          Δ compara las dos últimas respuestas recibidas. El historial simulado
          inicial queda fuera del cálculo.
        </small>
      </section>
      <section>
        <h2>Historial de envíos</h2>
        <div className="scroll">
          <table>
            <tbody>
              {history.map((r, i) => (
                <tr key={i}>
                  <td>{cases.find((c) => c.id === r.id)?.name || r.id}</td>
                  <td>
                    {stamp(r.created)} · {r.kind}
                  </td>
                  <td>
                    {r.state}
                    {r.reminder && " · Recordatorio " + r.reminder}
                  </td>
                  <td>
                    {r.url ? (
                      <a href={r.url} target="_blank" rel="noopener">
                        Abrir formulario ↗
                      </a>
                    ) : r.at ? (
                      r.total + "/27 · " + stamp(r.at)
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!history.length && (
          <p>Acá aparecerán los envíos programados y los QR generados.</p>
        )}
      </section>
    </>
  );
}
export function Configuration({ id }) {
  const {
      cloud,
      cases,
      api,
      tracking: { plans, live },
      update,
      close,
      refresh,
    } = usePanel(),
    plan = plans.find((x) => x.id === id);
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
      due = now ? Date.now() : Date.parse(f.due.value + ":00-03:00");
    const confirmLive = !!f.confirmLive?.checked;
    if (e.nativeEvent.submitter?.name === "once") {
      if (!confirmLive) return warn("Confirmá el envío real a esta dirección.");
      if (busy) return;
      lock("once");
      try {
        const { state } = await api.sendOnce({
          id,
          email: f.address.value.trim(),
          confirmLive,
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
      (active && live && !confirmLive)
    )
      return warn(
        "Verificá la fecha futura, la activación y la confirmación del envío.",
      );
    lock(now ? "now" : "save");
    const email = f.address.value.trim();
    try {
      await api.plan({
        id,
        email,
        period: +f.period.value,
        remind: f.remind.checked,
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
