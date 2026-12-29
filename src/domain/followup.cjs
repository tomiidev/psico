exports.validEmail = (email) =>
  typeof email === "string" &&
  email.length <= 254 &&
  /^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email);

exports.validPlan = (
  { email, due, period, active, remind, confirmLive, contactConsent },
  live,
) => {
  if (
    !exports.validEmail(email) ||
    !Number.isSafeInteger(due) ||
    due < 0 ||
    due > 8640000000000000 ||
    ![7, 14, 28].includes(period) ||
    typeof active !== "boolean" ||
    typeof remind !== "boolean" ||
    (contactConsent !== undefined && typeof contactConsent !== "boolean") ||
    (active && live && contactConsent !== true) ||
    (active && live && !confirmLive)
  )
    return false;
  return true;
};
// El esquema exige un número. Este valor supera cualquier fecha válida de JS.
exports.inviteExpiry = (kind, created) =>
  kind === "QR" ? Number.MAX_SAFE_INTEGER : created + 3 * 86400000;

exports.validAnswers = (answers) =>
  Array.isArray(answers) &&
  answers.length === 9 &&
  answers.every((n) => Number.isInteger(n) && n >= 0 && n <= 3);

exports.nextDue = (due, period, now) => {
  const step = period * 86400000;
  return due + (Math.floor((now - due) / step) + 1) * step;
};
