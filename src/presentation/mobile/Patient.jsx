import { Notifications, toast } from "../Notifications";
import { useState, useEffect, useRef } from "react";
import { questions, options } from "../../domain/questions.mjs";

export function Questionnaire({ request, token }) {
  const [step, set] = useState("loading"),
    [answers, save] = useState([]),
    [editing, edit] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState(false),
    screen = useRef(null);
  async function send(submit = false) {
    lock(true);
    fail(false);
    try {
      const result = await request(submit ? "submit" : "check", {
        token,
        answers: submit ? answers : undefined,
      });
      if (submit && !result.used) toast.success("Respuestas recibidas");
      set(result.used ? "used" : submit ? "done" : 0);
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
        <small>Demo · Usá datos ficticios</small>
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
        {typeof step === "number" ? (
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
                Solo al enviar, el panel profesional de prueba recibirá tus
                respuestas. Podés cerrar sin enviar.
              </small>
            )}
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
                  El registro llegó al panel de prueba. Podés cerrar esta
                  ventana.
                </p>
              </>
            )}
            {help}
          </>
        )}
      </main>
      <footer>
        PHQ-9 adaptado para demostración · Sin diagnóstico ni atención en tiempo
        real. Si estás en peligro, buscá ayuda en una emergencia ahora. No
        esperes una respuesta del formulario.
      </footer>
    </>
  );
}
