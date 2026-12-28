const normalize = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function patientName(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function initials(name) {
  return (
    patientName(name)
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0])
      .join("") || "—"
  );
}

export function matchesPatient({ id, name }, query) {
  return normalize(patientName(name) + " " + id).includes(
    normalize(query.trim()),
  );
}
