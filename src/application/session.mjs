export async function resolveSession(row, { identity, enabled, fingerprint }) {
  if (typeof row?.username !== "string" || !row.username) return null;
  const member = await identity(row.username);
  if (
    !member ||
    !(await enabled(member)) ||
    member.professionalId !== row.professionalId ||
    fingerprint(member) !== row.account
  )
    return null;
  const { tenantId, professionalId, role } = member;
  return {
    username: row.username,
    tenantId,
    professionalId,
    role,
    ...(member.account ? { account: member.account } : {}),
    expires: row.expires,
  };
}

export async function authenticate({ username, password }, ports) {
  if (typeof username !== "string") return { error: "invalid" };
  const name = username.trim().toLowerCase();
  if (!/^[a-z0-9._@-]{1,80}$/.test(name)) return { error: "invalid" };
  if (!(await ports.allow(name))) return { error: "limited" };
  const member = await ports.identity(name);
  if (
    typeof password !== "string" ||
    !(await ports.verify(member?.account)) ||
    !member ||
    !(await ports.enabled(member))
  )
    return { error: "invalid" };
  await ports.ensureAgenda(member);
  return { token: await ports.issue(member, name) };
}
