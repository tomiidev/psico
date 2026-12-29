import { validationFeedback } from "../formValidation";
import { toast } from "../Notifications";
import { useState } from "react";
import { usePanel, Title } from "../panel/context";
import {
  today,
  DAY,
  MIN,
  ymd,
  hm,
  dayName,
  midnight,
} from "../../domain/calendar.mjs";
import {
  initialSlot,
  previewBooking,
  bookingError,
} from "../../application/booking.mjs";
function Visit({ row, personal = false }) {
  const { clientFor, periodLabel, go, open } = usePanel(),
    c = clientFor(row),
    end = row.start + row.minutes * MIN,
    ended = end <= Date.now();
  return (
    <div className={"visit " + (ended ? "elapsed" : "")}>
      <div className="timebox">
        {hm(row.start)}
        <small>{hm(end)}</small>
      </div>
      <div className="visitTitle">
        {personal ? (
          dayName(row.start, true)
        ) : c.name ? (
          <button className="link" onClick={() => go(c)}>
            {c.name}
          </button>
        ) : (
          row.id
        )}
        <small>
          {row.minutes} min · {periodLabel(row.period)}
          {ended && " · Pasada"}
        </small>
      </div>
      <div className="tools">
        {!personal && c.name && !c.archived && (
          <button className="link" onClick={() => go(c, true)}>
            Nota
          </button>
        )}
        {!ended && (
          <>
            <button onClick={() => open("booking", { row })}>Reagendar</button>
            <button
              className="danger"
              onClick={() => open("booking", { row, cancel: true })}
            >
              Cancelar
            </button>
          </>
        )}
      </div>
    </div>
  );
}
export function PatientAgenda() {
  const { upcoming, p } = usePanel(),
    rows = upcoming(p);
  return rows.length ? (
    <section className="appointments">
      <small>Próxima sesión</small>
      <Visit row={rows[0]} personal />
      {rows.length > 1 && (
        <details>
          <summary>Ver {rows.length - 1} más</summary>
          {rows.slice(1).map((row) => (
            <Visit row={row} key={row.num} personal />
          ))}
        </details>
      )}
    </section>
  ) : null;
}

function sessionCount(n) {
  return n + (n === 1 ? " sesión" : " sesiones");
}

export function Calendar() {
  const { day: d, setDay, onDay, open } = usePanel();
  const dayIndex = (new Date(d).getUTCDay() + 6) % 7;
  const monday = d - dayIndex * DAY;
  const week = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map(
    (name, i) => {
      const date = monday + i * DAY;
      return { date, name, visits: onDay(date) };
    },
  );
  const rows = week[dayIndex].visits;
  const total = week.reduce((sum, day) => sum + day.visits.length, 0);
  const peak = Math.max(1, ...week.map((day) => day.visits.length));
  const minutes = rows.reduce((sum, row) => sum + row.minutes, 0);
  const current = today();
  const book = () => open("booking", { fromDay: true });
  return (
    <div className="agendaView">
      <div className="agendaHeading">
        <div>
          <h1>Agenda</h1>
          <small>Hora de Uruguay</small>
        </div>
        <button className="primary" onClick={book}>
          ＋ Agendar sesión
        </button>
      </div>
      <section className="planner" aria-label="Agenda semanal">
        <div className="agendaHeading">
          <div>
            <h2>
              {dayName(monday)} – {dayName(monday + 6 * DAY)}
            </h2>
            <small>{sessionCount(total)} en la semana</small>
          </div>
          <div className="agendaNav">
            <div className="tools">
              <button
                aria-label="Semana anterior"
                onClick={() => setDay(d - 7 * DAY)}
              >
                ‹
              </button>
              <button onClick={() => setDay(current)}>Hoy</button>
              <button
                aria-label="Semana siguiente"
                onClick={() => setDay(d + 7 * DAY)}
              >
                ›
              </button>
            </div>
            <input
              aria-label="Ir a fecha"
              type="date"
              value={ymd(d)}
              min="2000-01-01"
              max="2099-12-31"
              onChange={(e) =>
                e.target.value && setDay(midnight(e.target.value))
              }
            />
          </div>
        </div>
        <div className="week">
          {week.map(({ name, date, visits }) => (
            <button
              key={date}
              onClick={() => setDay(date)}
              aria-label={
                dayName(date, true) + ", " + sessionCount(visits.length)
              }
              aria-pressed={date === d}
              aria-current={date === current ? "date" : undefined}
            >
              <small>{date === current ? "Hoy" : name}</small>
              <b>{new Date(date).getUTCDate()}</b>
              <span className="agendaBar" aria-hidden="true">
                <span style={{ width: (100 * visits.length) / peak + "%" }} />
              </span>
              <small>
                {visits.length ? (
                  <>
                    {visits.length}
                    <span> {visits.length === 1 ? "cita" : "citas"}</span>
                  </>
                ) : (
                  "Libre"
                )}
              </small>
            </button>
          ))}
        </div>
      </section>
      <section className="agendaDay" aria-label="Sesiones del día">
        <div className="agendaHeading" aria-live="polite">
          <h2>{dayName(d, true)}</h2>
          <div className="agendaTotals">
            <b>{sessionCount(rows.length)}</b>
            {minutes > 0 && (
              <span>
                {minutes >= 60 && Math.floor(minutes / 60) + " h "}
                {minutes % 60 !== 0 && (minutes % 60) + " min"}
              </span>
            )}
          </div>
        </div>
        {rows.length ? (
          rows.map((r) => <Visit row={r} key={r.num} />)
        ) : (
          <div className="agendaEmpty">
            <p>No hay consultas agendadas para este día.</p>
            <button className="link" onClick={book}>
              Agendar para este día
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
export function Booking({ row, cancel, fromDay }) {
  const {
    calendar,
    cases,
    p,
    day,
    setDay,
    mode,
    clientFor,
    labelTime,
    suggest,
    futureRows,
    api,
    acceptCalendar,
    close,
  } = usePanel();
  const c = row ? clientFor(row) : p,
    series = row ? futureRows(row) : [];
  const [fields, set] = useState(() =>
      initialSlot(row, fromDay ? day : null, suggest),
    ),
    [error, warn] = useState(""),
    [busy, lock] = useState(false),
    [revision, revise] = useState(calendar.version);
  const { slots, multiple, info, data } = previewBooking(
    fields,
    row,
    series,
    suggest,
  );
  function bind(key) {
    return {
      value: fields[key],
      onChange: (e) => {
        warn("");
        set({ ...fields, [key]: e.target.value });
      },
    };
  }
  async function restore(result, id) {
    try {
      const restored = await api.agenda({
        action: "restore",
        undo: result.undo,
        id,
        revision: result.version,
      });
      acceptCalendar(restored);
      if (restored.error) toast.error(bookingError(restored));
      else toast.success("Reserva restaurada");
    } catch {
      toast.error("No se pudo restaurar. Revisá la agenda.");
    }
  }
  async function submit(e) {
    e.preventDefault();
    lock(true);
    const id = fromDay ? e.currentTarget.elements.sessionPatient.value : c.id;
    try {
      const result = await api.agenda({
        id,
        revision,
        num: row?.num,
        action: cancel ? "cancel" : row ? "move" : "create",
        ...(cancel ? { scope: fields.scope } : data),
      });
      acceptCalendar(result);
      if (result.error) {
        revise(result.version);
        warn(bookingError(result));
        return;
      }
      close();
      if (mode === "calendar" && !cancel) setDay(midnight(fields.date));
      if (result.undo)
        toast.success((item) => (
          <>
            {result.affected === 1
              ? "Sesión cancelada"
              : result.affected + " sesiones canceladas"}
            <button
              type="button"
              onClick={() => {
                toast.remove(item.id);
                restore(result, id);
              }}
            >
              Deshacer
            </button>
          </>
        ));
      else
        toast.success(
          result.affected === 1
            ? "Sesión guardada"
            : result.affected + " sesiones guardadas",
        );
    } catch {
      warn("No pudimos confirmar. Revisá la conexión y la agenda.");
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <Title>
        {cancel ? "Cancelar" : row ? "Reagendar" : "Agendar"} sesión
      </Title>
      <form id="booking" onSubmit={submit} {...validationFeedback(warn)}>
        {fromDay ? (
          <label>
            Paciente
            <select id="sessionPatient" required defaultValue="">
              <option value="">Elegí un paciente</option>
              {cases
                .filter((x) => !x.archived)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.id}
                  </option>
                ))}
            </select>
          </label>
        ) : (
          <p>
            <b>{c.name}</b> · {cancel ? labelTime(row.start) : c.id}
          </p>
        )}
        {!cancel && (
          <>
            {row && <p>Actual · {labelTime(row.start)}</p>}
            <div className="sessionFields">
              <label>
                Fecha
                <input
                  type="date"
                  id="sessionDate"
                  min={ymd(today())}
                  max="2099-12-31"
                  required
                  {...bind("date")}
                />
              </label>
              <label>
                Hora
                <input
                  type="time"
                  id="sessionTime"
                  required
                  {...bind("time")}
                />
              </label>
              <label>
                Minutos
                <input
                  type="number"
                  id="minutes"
                  min="10"
                  max="240"
                  required
                  {...bind("minutes")}
                />
              </label>
            </div>
            <small id="slotTitle">
              {multiple
                ? "Horarios libres en todas las fechas"
                : "Horarios libres para ese día"}
            </small>
            <div className="tools" id="slots">
              {slots.length
                ? slots.map((t) => (
                    <button
                      type="button"
                      key={t}
                      className={t === data.start ? "chosen" : ""}
                      onClick={() => {
                        set({ ...fields, time: hm(t) });
                        warn("");
                      }}
                    >
                      {hm(t)}
                    </button>
                  ))
                : "Sin sugerencias entre las 8 y las 20 h."}
            </div>
          </>
        )}
        {row ? (
          series.length > 1 && (
            <label>
              Aplicar a
              <select id="scope" {...bind("scope")}>
                <option value="one">Solo esta sesión</option>
                <option value="future">
                  Esta y las siguientes ({series.length})
                </option>
              </select>
            </label>
          )
        ) : (
          <div className="pair">
            <label>
              Repetición
              <select id="repeat" {...bind("repeat")}>
                <option value="0">No se repite</option>
                <option value="7">Semanal</option>
                <option value="14">Cada 2 semanas</option>
                <option value="28">Cada 4 semanas</option>
              </select>
            </label>
            <label id="repeatCount">
              Total de sesiones
              <input
                id="count"
                type="number"
                min={data.period ? 2 : 1}
                max="52"
                disabled={!data.period}
                required
                {...bind("count")}
                value={data.period ? fields.count : 1}
              />
            </label>
          </div>
        )}
        {cancel ? (
          <p>
            El horario quedará libre. Se conservarán las notas y la historia
            clínica.
          </p>
        ) : (
          <p id="bookingInfo">{info}</p>
        )}
        <p role="alert" id="bookingError">
          {error}
        </p>
        <button
          aria-busy={busy}
          disabled={busy}
          className={cancel ? "destructive" : "primary"}
          type="submit"
        >
          {cancel
            ? "Confirmar cancelación"
            : row
              ? "Guardar cambio"
              : "Confirmar reserva"}
        </button>
      </form>
      <small>
        Hora de Uruguay · Sin avisos automáticos al paciente. Demo sin
        diagnóstico ni atención de urgencias.
      </small>
    </>
  );
}
