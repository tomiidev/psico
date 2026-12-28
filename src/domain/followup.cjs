exports.validPlan = (
  { email, due, period, active, remind, confirmLive },
  live,
) => {
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ||
    !Number.isSafeInteger(due) ||
    due < 0 ||
    due > 8640000000000000 ||
    ![7, 14, 28].includes(period) ||
    typeof active !== "boolean" ||
    typeof remind !== "boolean" ||
    (active && live && !confirmLive)
  )
    return false;
  return true;
};
exports.validAnswers = (answers) =>
  Array.isArray(answers) &&
  answers.length === 9 &&
  answers.every((n) => Number.isInteger(n) && n >= 0 && n <= 3);
