const { identityErrors } = require("../domain/identity.cjs");
const isPDF = (bytes) => [37, 80, 68, 70, 45].every((v, i) => bytes[i] === v);
const valid = (s, n) => typeof s === "string" && s.length <= n;
module.exports = function updateProfile(
  repository,
  newId,
  decode,
  now = Date.now,
) {
  return function update(data) {
    const {
      action,
      name,
      phone = action === "create" ? "" : undefined,
      birth = action === "create" ? "" : undefined,
      email = action === "create" ? "" : undefined,
      reason,
      background,
      goals,
      next,
      body,
      path,
      title,
      base64,
    } = data;
    const id =
      action === "create"
        ? "PAC-" + newId().slice(0, 12).replace("-", "").toUpperCase()
        : data.id;
    const at = now();
    switch (action) {
      case "create":
      case "personal":
        if (
          [email, phone, birth].includes(undefined) ||
          Object.keys(identityErrors({ name, phone, birth, email }, at)).length
        )
          return;
        return repository.saveIdentity({
          id,
          name: name.trim(),
          phone,
          birth,
          email,
          at,
        });
      case "clinical":
        if (![reason, background, goals, next].every((s) => valid(s, 10000)))
          return;
        repository.saveHistory({ id, reason, background, goals, next });
        return { id };
      case "note":
        if (
          !valid(body, 30000) ||
          !body.trim() ||
          (path !== null &&
            !(
              Array.isArray(path) &&
              path.length === 2 &&
              path.every((x) => valid(x, 300) && x.trim())
            ))
        )
          return;
        const day = data.sessionDay ?? "";
        if (
          day &&
          (!valid(day, 10) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
            !Number.isFinite(Date.parse(day)) ||
            new Date(day).toISOString().slice(0, 10) !== day ||
            day > new Date(at - 10800000).toISOString().slice(0, 10))
        )
          return;
        const num = repository.saveNote({ id, at, body, path, day });
        return { at, num };
      case "document":
        if (!valid(title, 200) || !valid(base64, 7000000)) return;
        const content = decode(base64);
        if (content.length > 5242880 || !isPDF(content)) return;
        return {
          num: repository.savePDF({ id, title, at, content }),
          at,
          title,
        };
    }
  };
};
