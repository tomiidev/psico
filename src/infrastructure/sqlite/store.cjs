const { validPlan, inviteExpiry } = require("../../domain/followup.cjs");
const { DatabaseSync } = require("node:sqlite");
const { randomBytes } = require("node:crypto");

const day = 86400000;
function createStore(
  base,
  dir = require("node:path").resolve(__dirname, "../../../storage/sqlite"),
  env = process.env,
  { seedDemo = false, key } = {},
) {
  if (dir) require("node:fs").mkdirSync(dir, { recursive: true });
  const open = (name) =>
    key
      ? require("../vault.cjs").database(dir, name, key)
      : new DatabaseSync(dir ? dir + "/" + name + ".sqlite" : ":memory:");
  const db = open("seguimientos"),
    contacts = open("directorio");
  contacts.exec(
    "CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY,email TEXT NOT NULL)",
  );
  db.exec(`CREATE TABLE IF NOT EXISTS plans(id TEXT PRIMARY KEY,due INTEGER,period INTEGER,remind INTEGER,active INTEGER,live INTEGER);
 CREATE TABLE IF NOT EXISTS invites(token TEXT PRIMARY KEY,id TEXT,kind TEXT,created INTEGER,expires INTEGER,state TEXT,remindAt INTEGER,reminder TEXT);
 CREATE TABLE IF NOT EXISTS routines(token TEXT PRIMARY KEY, payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS responses(token TEXT PRIMARY KEY,id TEXT,at INTEGER,answers TEXT,total INTEGER);
 UPDATE invites SET state='Verificar envío' WHERE state='Enviando';
 UPDATE invites SET reminder='Verificar envío' WHERE reminder='Enviando';`);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const contact = (id) =>
    contacts.prepare("SELECT email FROM contacts WHERE id=?").get(id)?.email ||
    "";
  const { live, link, send } = require("../mail/transport.cjs")(base, env);
  const lookup = (key) => get("SELECT * FROM invites WHERE token=?", key);
  function issue(id, kind, now, remind = false) {
    const key = randomBytes(24).toString("base64url");
    run(
      "UPDATE invites SET state='Reemplazado',expires=0 WHERE id=? AND kind=? AND state!='Respondido' AND expires>?",
      id,
      kind,
      now,
    );
    run(
      "INSERT INTO invites VALUES(?,?,?,?,?,?,?,NULL)",
      key,
      id,
      kind,
      now,
      inviteExpiry(kind, now),
      kind === "QR" ? "Pendiente" : "Enviando",
      remind ? now + day : null,
    );
    return key;
  }
  function submit(token, answers, at = Date.now(), routine) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const item = lookup(token);
      if (!item || item.expires <= at || item.state === "Respondido") {
        db.exec("ROLLBACK");
        return false;
      }
      run(
        "INSERT INTO responses VALUES(?,?,?,?,?)",
        token,
        item.id,
        at,
        JSON.stringify(answers),
        answers.reduce((a, b) => a + b, 0),
      );
      run(
        "UPDATE invites SET state='Respondido',remindAt=NULL WHERE token=?",
        token,
      );
      if (routine)
        run("INSERT INTO routines VALUES(?,?)", token, JSON.stringify(routine));
      db.exec("COMMIT");
      return true;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function results(patientId) {
    const out = {};
    for (const r of db
      .prepare(
        "SELECT id,at,answers,total,payload FROM responses LEFT JOIN routines USING(token) " +
          (patientId ? "WHERE id=? " : "") +
          "ORDER BY at,responses.rowid",
      )
      .all(...(patientId ? [patientId] : [])))
      (out[r.id] ??= []).push({
        at: r.at,
        total: r.total,
        answers: JSON.parse(r.answers),
        ...(r.payload && { routine: JSON.parse(r.payload) }),
      });
    return out;
  }
  function plan({ id, email, due, period, remind, active, confirmLive }) {
    if (!validPlan({ email, due, period, active, remind, confirmLive }, live))
      return false;
    if (contact(id) !== email || !active)
      run(
        "UPDATE invites SET expires=0,state='Cancelado' WHERE id=? AND kind!='QR' AND expires>? AND state!='Respondido'",
        id,
        Date.now(),
      );
    contacts
      .prepare("INSERT OR REPLACE INTO contacts VALUES(?,?)")
      .run(id, email);
    run(
      "INSERT OR REPLACE INTO plans VALUES(?,?,?,?,?,?)",
      id,
      due,
      period,
      +remind,
      +active,
      +live,
    );
    if (!remind) run("UPDATE invites SET remindAt=NULL WHERE id=?", id);
    return true;
  }

  const tick = require("../../application/reminders.cjs")({
    live,
    send,
    lookup,
    issue,
    contact,
    settle: (field, key, state) =>
      run(
        "UPDATE invites SET " +
          field +
          "=? WHERE token=? AND " +
          field +
          "='Enviando'",
        state,
        key,
      ),
    duePlans: (now) =>
      db
        .prepare("SELECT * FROM plans WHERE active=1 AND live=? AND due<=?")
        .all(+live, now),
    planById: (id) => get("SELECT * FROM plans WHERE id=?", id),
    reschedule: (due, id) => run("UPDATE plans SET due=? WHERE id=?", due, id),
    reminders: (now) =>
      db
        .prepare(
          "SELECT token FROM invites WHERE kind=? AND state='Pendiente' AND remindAt<=? AND expires>?",
        )
        .all(live ? "Email" : "Simulación", now, now),
    claim: (token) =>
      run(
        "UPDATE invites SET remindAt=NULL,reminder='Enviando' WHERE token=? AND state='Pendiente' AND remindAt IS NOT NULL",
        token,
      ).changes,
  });
  function snapshot() {
    const plans = db.prepare("SELECT * FROM plans").all();
    const history = db
      .prepare(
        "SELECT i.*,r.total,r.at FROM invites i LEFT JOIN responses r USING(token) ORDER BY created DESC,i.rowid DESC",
      )
      .all()
      .map(({ token, ...r }) => {
        if (r.expires <= Date.now() && r.state === "Pendiente")
          r.state = "Sin respuesta";
        if (!live && r.kind === "Simulación" && r.state === "Pendiente")
          r.url = link(token);
        return r;
      });
    return { live, plans, history };
  }
  return {
    agenda: require("./agenda.cjs")(db, run, get, seedDemo),
    ...require("./profiles.cjs")(db, contacts, run, get, contact),
    lookup,
    submit,
    results,
    plan,
    issue,
    tick,
    snapshot,
    contact,
    close() {
      db.close();
      contacts.close();
    },
  };
}
module.exports = createStore;
