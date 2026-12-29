import routines from "../domain/routine.cjs";
export function RoutineAnswers({ routine }) {
  return (
    <dl>
      {Object.entries(routines.habits).map(([key, label]) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>
            {routine[key]} · {routine[key + "Days"]}/7 días
          </dd>
        </div>
      ))}
      <div>
        <dt>Actividad física</dt>
        <dd>{routine.activity}/7 días</dd>
      </div>
      <div>
        <dt>Siesta</dt>
        <dd>{routine.naps}/7 días</dd>
      </div>
    </dl>
  );
}
