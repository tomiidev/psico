const habits = {
  wake: "Despertarte",
  start: "Empezar tus actividades",
  meal: "Hacer tu comida principal",
  bed: "Acostarte",
};
const keys = Object.keys(habits);
const days = (n) => Number.isInteger(n) && n >= 0 && n <= 7;
function scoreRoutine(input) {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).length !== keys.length * 2 + 2 ||
    !days(input.naps) ||
    !days(input.activity)
  )
    return null;
  let count = 0;
  for (const key of keys) {
    if (
      typeof input[key] !== "string" ||
      !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(input[key]) ||
      !days(input[key + "Days"])
    )
      return null;
    count += input[key + "Days"];
  }
  return {
    ...input,
    version: 1,
    score: Math.round((100 * count) / (7 * keys.length)),
  };
}
module.exports = { habits, scoreRoutine };
