import { RoutineAnswers } from "../RoutineAnswers";
import routines from "../../domain/routine.cjs";
import { Notifications, toast } from "../Notifications";
import { useState, useEffect, useRef } from "react";
import { questions, options } from "../../domain/questions.mjs";

export function Questionnaire({ request, token }) {
  const [step, set] = useState("loading"),
    [routine, setRoutine] = useState(),
    [answers, save] = useState([]),
    [editing, edit] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState(false),
    [program, setProgram] = useState(null),
    screen = useRef(null);
  async function send(submit = false) {
    lock(true);
    fail(false);
    try {
      const result = await request(submit ? "submit" : "check", {
        token,
        kind: "program",
        routine: submit ? routine : undefined,
        answers: submit ? answers : undefined,
      });
      if (submit && !result.used) toast.success("Respuestas recibidas");
      if (result.program) setProgram(result.program);
      set(
        result.used
          ? "used"
          : submit
            ? "done"
            : result.program
              ? "program"
              : "intro",
      );
    } catch (e) {
      if (e.status === 410) set("expired");
      else if (e.status === 409) set("used");
      else if (submit) fail(true);
      else set("error");
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    send();
  }, []);
  useEffect(() => {
    screen.current.focus();
    window.scrollTo(0, 0);
  }, [step]);
  if (program)
    return (
      <ProgramQuestionnaire
        request={request}
        token={token}
        program={program}
        initial={step}
      />
    );
  const help = answers[8] > 0 && (
    <aside>
      Si estos pensamientos te afectan, contactá a un profesional de salud
      cuanto antes. Si sentís que podés hacerte daño, acudí a una emergencia
      ahora y pedile a alguien de confianza que te acompañe. Este envío no
      solicita asistencia.
    </aside>
  );
  return (
    <>
      <Notifications />
      <header>
        <b>
          <svg width="32" height="32" viewBox="0 0 34 34">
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
        </b>
        <small>Formulario de seguimiento</small>
      </header>
      <main id="screen" ref={screen} tabIndex={-1} aria-live="polite">
        {step === "loading" && (
          <span className="loading">Abriendo tu registro…</span>
        )}
        {step === "error" && (
          <>
            <h1>No pudimos conectar</h1>
            <button disabled={busy} aria-busy={busy} onClick={() => send()}>
              Volver a intentar
            </button>
          </>
        )}
        {step === "intro" ? (
          <>
            <h1>Antes de comenzar</h1>
            <p>
              Este formulario es opcional. Si lo enviás, tus respuestas se
              compartirán con el profesional que te dio este enlace para
              conversar sobre ellas. No se revisan en tiempo real y este
              formulario no es un canal de urgencias.
            </p>
            <p>
              Podés cerrar la página antes de enviar. Si necesitás ayuda
              inmediata, contactá a emergencias o a alguien de confianza.
            </p>
            <button className="submit" onClick={() => set(0)}>
              Comenzar
            </button>
            <button className="back" onClick={() => set("declined")}>
              No quiero responder
            </button>
          </>
        ) : typeof step === "number" ? (
          <>
            <div className="line">
              <small>Pregunta {step + 1} de 9</small>
              <small>Últimas 2 semanas</small>
            </div>
            <progress aria-label="Pregunta actual" value={step + 1} max="9" />
            <p>
              Durante las últimas dos semanas, ¿con qué frecuencia te molestó lo
              siguiente?
            </p>
            <h1>{questions[step]}</h1>
            {options.map((opt, i) => (
              <button
                key={opt}
                className={answers[step] === i ? "selected" : ""}
                aria-pressed={answers[step] === i}
                onClick={() => {
                  save(Object.assign([...answers], { [step]: i }));
                  set(editing || step === 8 ? "review" : step + 1);
                }}
              >
                {opt}
                <i />
              </button>
            ))}
            {(editing || step > 0) && (
              <button
                className="back"
                onClick={() => set(editing ? "review" : step - 1)}
              >
                {editing ? "Volver al resumen" : "← Anterior"}
              </button>
            )}
            {step === 0 && (
              <small>
                Al terminar las 9 preguntas podés agregar tus rutinas de los
                últimos 7 días. Solo al enviar, el panel profesional de prueba
                recibirá tus respuestas. Podés cerrar sin enviar.
              </small>
            )}
          </>
        ) : step === "routine" ? (
          <>
            {help}
            <RoutineForm
              value={routine}
              cancel={() => set("review")}
              done={(value) => {
                setRoutine(value);
                set("review");
              }}
            />
          </>
        ) : step === "review" ? (
          <>
            {error && (
              <aside>
                No pudimos confirmar el envío. Revisá la conexión y volvé a
                intentar.
              </aside>
            )}
            {help}
            <h1>Revisá tus respuestas</h1>
            <p>Tocá una respuesta para cambiarla antes de enviar.</p>
            <button
              className="routineLink"
              disabled={busy}
              onClick={() => set("routine")}
            >
              <div>
                {routine ? "Editar rutinas" : "Agregar rutinas"}
                <small>
                  {routine
                    ? "Se incluirán al enviar"
                    : "Opcional · Últimos 7 días"}
                </small>
              </div>
              <span aria-hidden="true">→</span>
            </button>
            {routine && (
              <>
                <section className="routinePreview">
                  <h2>Tus respuestas de rutinas</h2>
                  <RoutineAnswers routine={routine} />
                </section>
                <button
                  disabled={busy}
                  className="back"
                  onClick={() => setRoutine(undefined)}
                >
                  Quitar rutinas
                </button>
              </>
            )}
            <button
              className="submit"
              aria-busy={busy}
              disabled={busy}
              onClick={() => send(true)}
            >
              {busy ? "Enviando…" : "Enviar respuestas"}
            </button>
            {answers.map((a, i) => (
              <button
                key={i}
                disabled={busy}
                className="review"
                onClick={() => {
                  edit(true);
                  set(i);
                }}
              >
                {i + 1}. {questions[i]}
                <span>{options[a]} · Editar</span>
              </button>
            ))}
          </>
        ) : (
          <>
            {step === "expired" && (
              <>
                <h1>El enlace ya no está disponible</h1>Pedí uno nuevo al
                profesional.
              </>
            )}
            {step === "used" && (
              <>
                <h1>Este enlace ya fue utilizado</h1>Podés cerrar esta ventana.
              </>
            )}
            {step === "done" && (
              <>
                <h1>✓ Respuestas recibidas</h1>
                <p>
                  El profesional que te compartió el enlace podrá revisar tus
                  respuestas. Podés cerrar esta ventana; este envío no solicita
                  una respuesta inmediata.
                </p>
              </>
            )}
            {step === "declined" && (
              <>
                <h1>No se envió ninguna respuesta</h1>
                <p>
                  Podés cerrar esta ventana. Si querés conversar sobre el
                  formulario, contactá al profesional que te lo compartió.
                </p>
              </>
            )}
            {help}
          </>
        )}
      </main>
      <footer>
        Formulario de seguimiento · No ofrece diagnóstico ni atención en tiempo
        real. Si estás en peligro, buscá ayuda en una emergencia ahora. No
        esperes una respuesta del formulario.
      </footer>
    </>
  );
}

function ProgramQuestionnaire({ request, token, program, initial }) {
  const [step, setStep] = useState(initial),
    [answers, setAnswers] = useState(program.questions.map(() => "")),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  async function submit() {
    setBusy(true);
    setError(false);
    try {
      await request("submit", { token, answers });
      setStep("done");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Notifications />
      <header>
        <b>Pulso</b>
        <small>Programa de seguimiento</small>
      </header>
      <main id="screen" tabIndex={-1}>
        {step === "used" ? (
          <>
            <h1>Este programa ya fue respondido</h1>
            <p>Gracias por participar.</p>
          </>
        ) : step === "done" ? (
          <>
            <h1>Respuestas recibidas</h1>
            <p>Gracias por completar el programa.</p>
          </>
        ) : step === "program" ? (
          <>
            <small>Programa personalizado</small>
            <h1>{program.name}</h1>
            {program.description && <p>{program.description}</p>}
            <p>
              Si enviás tus respuestas, las recibirá el profesional que te
              compartió este programa para conversar sobre ellas. No se revisan
              en tiempo real y el formulario no es un canal de urgencias. Podés
              cerrar esta página antes de enviar.
            </p>
            <h2>Actividades</h2>
            <ol>
              {program.activities.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ol>
            <button className="submit" onClick={() => setStep("questions")}>
              Comenzar seguimiento
            </button>
            <button className="back" onClick={() => setStep("declined")}>
              No quiero responder
            </button>
          </>
        ) : step === "declined" ? (
          <>
            <h1>No se envió ninguna respuesta</h1>
            <p>
              Podés cerrar esta ventana. Si querés conversar sobre el programa,
              contactá al profesional que te lo compartió.
            </p>
          </>
        ) : (
          <>
            <h1>Tu seguimiento</h1>
            <p>
              Respondé estas preguntas para compartir cómo te fue con las
              actividades.
            </p>
            {program.questions.map((q, i) => (
              <label className="programAnswer" key={i}>
                {i + 1}. {q}
                <textarea
                  required
                  maxLength="2000"
                  value={answers[i]}
                  onChange={(e) =>
                    setAnswers(
                      answers.map((a, j) => (j === i ? e.target.value : a)),
                    )
                  }
                  rows="3"
                />
              </label>
            ))}
            {error && (
              <aside>
                No pudimos enviar las respuestas. Revisá la conexión e intentá
                otra vez.
              </aside>
            )}
            <button
              className="submit"
              disabled={busy || answers.some((a) => !a.trim())}
              onClick={submit}
            >
              {busy ? "Enviando…" : "Enviar respuestas"}
            </button>
          </>
        )}
      </main>
    </>
  );
}

function RoutineForm({ value, cancel, done }) {
  function days(name, label) {
    return (
      <select
        aria-label={label}
        required
        name={name}
        defaultValue={value?.[name] ?? ""}
      >
        <option value="" disabled>
          Días
        </option>
        {Array.from({ length: 8 }, (_, i) => (
          <option key={i} value={i}>
            {i} de 7
          </option>
        ))}
      </select>
    );
  }
  return (
    <form
      className="routineForm"
      onSubmit={(e) => {
        e.preventDefault();
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        for (const key of Object.keys(fields))
          if (!Object.hasOwn(routines.habits, key))
            fields[key] = Number(fields[key]);
        done(fields);
      }}
    >
      <small>Últimos 7 días · Opcional</small>
      <h1>Tus rutinas</h1>
      <p>
        Indicá tu hora habitual y en cuántos días la mantuviste, hasta una hora
        antes o después.
      </p>
      {Object.entries(routines.habits).map(([key, label]) => (
        <fieldset key={key}>
          <legend>{label}</legend>
          <div className="line">
            <input
              aria-label={"Hora de " + label.toLowerCase()}
              type="time"
              required
              name={key}
              defaultValue={value?.[key]}
            />
            {days(key + "Days", "Días de " + label.toLowerCase())}
          </div>
        </fieldset>
      ))}
      <p>¿Cuántos días hiciste lo siguiente?</p>
      <label className="line">
        Actividad física {days("activity", "Actividad física")}
      </label>
      <label className="line">Siesta {days("naps", "Siesta")}</label>
      <small>
        Al enviar, el profesional verá tus horarios y un porcentaje de
        regularidad. Podés omitir esta sección.
      </small>
      <button className="submit" type="submit">
        Incluir en el resumen
      </button>
      <button className="back" type="button" onClick={cancel}>
        Volver sin cambios
      </button>
    </form>
  );
}
