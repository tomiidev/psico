const messages = {
  sessionPatient: "Elegí un paciente.",
  sessionDate: "Elegí una fecha válida a partir de hoy.",
  sessionTime: "Ingresá una hora válida.",
  minutes: "Ingresá una duración de 10 a 240 minutos.",
  count: "Ingresá entre 2 y 52 sesiones.",
  address: "Ingresá un correo válido.",
  due: "Completá la fecha y la hora del envío.",
  reason: "Indicá el motivo de la corrección.",
};
export function validationFeedback(warn) {
  return {
    onInvalid(event) {
      event.preventDefault();
      const field = event.target;
      if (field === field.form.querySelector(":invalid")) {
        warn(messages[field.id || field.name] || "Completá el campo indicado.");
        field.focus();
      }
    },
    onInput() {
      warn("");
    },
  };
}
