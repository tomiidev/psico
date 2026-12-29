import { RoutineAnswers } from "../RoutineAnswers";
import { stamp } from "../../domain/calendar.mjs";

export function RoutineResponse({ record }) {
  if (!record?.routine)
    return (
      <section className="routineResponse" aria-label="Rutinas">
        <h3>Rutinas</h3>
        <p>
          {record
            ? "Esta evaluación no incluye rutinas."
            : "Todavía no hay rutinas registradas."}
        </p>
        <small>
          En la encuesta, después de la pregunta 9, elegí «Agregar rutinas» y
          luego «Incluir en el resumen» antes de enviar.
        </small>
      </section>
    );
  const { routine, at } = record;
  return (
    <section className="routineResponse" aria-label="Respuesta de rutinas">
      <div className="routineHeading">
        <div>
          <h3>Rutinas de los últimos 7 días</h3>
          <small>Respuesta del {stamp(at)}</small>
        </div>
        <div>
          Regularidad <b>{routine.score}%</b>
        </div>
      </div>
      <RoutineAnswers routine={routine} />
      <small>
        Los días por horario incluyen hasta una hora antes o después de la hora
        habitual.
      </small>
    </section>
  );
}
