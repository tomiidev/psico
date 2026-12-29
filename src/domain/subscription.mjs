export const label = (value) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 80;
export function validSubscription({ name, status, renewal }) {
  return !(
    !label(name) ||
    !["active", "trial", "suspended"].includes(status) ||
    typeof renewal !== "string" ||
    (renewal &&
      (!/^\d{4}-\d\d-\d\d$/.test(renewal) ||
        !Number.isFinite(Date.parse(renewal)) ||
        new Date(renewal).toISOString().slice(0, 10) !== renewal))
  );
}
