const todayUY = (at = Date.now()) =>
  new Date(at - 10800000).toISOString().slice(0, 10);
const digits = (s) => s.replace(/\D/g, "");
function identityErrors({ name, email = "", phone = "", birth = "" }, at) {
  const errors = {};
  if (typeof name !== "string" || !name.trim())
    errors.name = "Ingresá un nombre.";
  else if (name.length > 90 || !/\p{L}/u.test(name))
    errors.name =
      "Ingresá un nombre con al menos una letra y hasta 90 caracteres.";
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    (email && !/^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))
  )
    errors.email = "Ingresá un correo válido, como nombre@ejemplo.com.";
  if (
    typeof phone !== "string" ||
    phone.length > 40 ||
    (phone &&
      (!/^\+?(?:\d|\(\d+\))(?:[ .-]?(?:\d|\(\d+\)))*$/.test(phone) ||
        !/^\d{7,15}$/.test(digits(phone))))
  )
    errors.phone =
      "Ingresá entre 7 y 15 dígitos. Podés usar + al inicio, espacios, puntos, guiones y paréntesis.";
  if (
    typeof birth !== "string" ||
    (birth &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(birth) ||
        birth < "0001-01-01" ||
        !Number.isFinite(Date.parse(birth)) ||
        new Date(birth).toISOString().slice(0, 10) !== birth ||
        birth > todayUY(at)))
  )
    errors.birth =
      "Ingresá una fecha de nacimiento válida, hasta hoy inclusive.";
  return errors;
}
const normalize = (s) =>
  (s || "")
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
function duplicateFields(cases, fields, id) {
  const keys = {
    name: normalize,
    email: (s) => (s || "").trim().toLowerCase(),
    phone: (s) => digits(s || "").replace(/^(?:00598|598|0)(?=\d{8}$)/, ""),
  };
  return Object.keys(keys).filter((key) => {
    const value = keys[key](fields[key]);
    return (
      value &&
      cases.some((c) => (!id || c.id !== id) && keys[key](c[key]) === value)
    );
  });
}
module.exports = { identityErrors, duplicateFields, todayUY };
