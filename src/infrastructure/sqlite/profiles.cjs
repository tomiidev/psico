const localChart = require("../../application/localChart.cjs");
const { randomUUID, createHash } = require("node:crypto");
module.exports = function (db, contacts, run, get, contact) {
  contacts.exec(
    "CREATE TABLE IF NOT EXISTS identity(id TEXT PRIMARY KEY,name TEXT,phone TEXT,birth TEXT)",
  );
  db.exec(`CREATE TABLE IF NOT EXISTS histories(id TEXT PRIMARY KEY,reason TEXT,background TEXT,goals TEXT,next TEXT);
 CREATE TABLE IF NOT EXISTS archived(id TEXT PRIMARY KEY,at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS drafts(id TEXT,kind TEXT,content TEXT NOT NULL,PRIMARY KEY(id,kind));
 CREATE TABLE IF NOT EXISTS corrections(id TEXT,note INTEGER,version INTEGER,at INTEGER,body TEXT,reason TEXT,PRIMARY KEY(id,note,version));
 CREATE TABLE IF NOT EXISTS notes(id TEXT,at INTEGER,body TEXT,path TEXT);
 CREATE TABLE IF NOT EXISTS documents(id TEXT,title TEXT,at INTEGER,content BLOB)`);
  db.exec(
    "CREATE TABLE IF NOT EXISTS therapy(id TEXT PRIMARY KEY,payload TEXT NOT NULL)",
  );
  if (
    !db
      .prepare("PRAGMA table_info(notes)")
      .all()
      .some((c) => c.name === "sessionDay")
  )
    db.exec("ALTER TABLE notes ADD COLUMN sessionDay TEXT");
  const known = (id) =>
    !!contacts.prepare("SELECT 1 FROM identity WHERE id=?").get(id);
  const archived = (id) => !!get("SELECT 1 FROM archived WHERE id=?", id);
  function profiles(patientId) {
    function read(connection, sql, order = "") {
      const filter = patientId ? " WHERE id=?" : "";
      return connection
        .prepare(sql + filter + order)
        .all(...(patientId ? [patientId] : []));
    }
    const out = {};
    for (const r of read(contacts, "SELECT * FROM identity")) out[r.id] = r;
    for (const r of read(db, "SELECT * FROM histories"))
      (out[r.id] ??= {}).clinical = r;
    const edits = new Map();
    for (const { id, note, ...edit } of read(
      db,
      "SELECT * FROM corrections",
      " ORDER BY version",
    )) {
      const key = id + ":" + note;
      if (!edits.has(key)) edits.set(key, []);
      edits.get(key).push(edit);
    }
    for (const { id, num, at, body, path, sessionDay } of read(
      db,
      "SELECT rowid AS num,* FROM notes",
      " ORDER BY rowid DESC",
    ))
      ((out[id] ??= {}).notes ??= []).push({
        num,
        at,
        original: body,
        corrections: edits.get(id + ":" + num) ?? [],
        body: edits.get(id + ":" + num)?.at(-1)?.body ?? body,
        path: JSON.parse(path),
        sessionDay,
      });
    for (const { id, num, title, at } of read(
      db,
      "SELECT rowid AS num,id,title,at FROM documents",
      " ORDER BY rowid DESC",
    ))
      ((out[id] ??= {}).docs ??= []).push({ num, title, at });
    for (const { id, email } of read(contacts, "SELECT * FROM contacts"))
      (out[id] ??= {}).email = email;
    for (const { id } of read(db, "SELECT id FROM archived"))
      if (out[id]) out[id].archived = true;
    for (const { id, payload } of read(db, "SELECT id,payload FROM therapy"))
      if (out[id]) out[id].therapy = JSON.parse(payload);
    for (const { id, kind, content } of read(db, "SELECT * FROM drafts")) {
      if (!out[id]) continue;
      const value = JSON.parse(content);
      if (kind === "note") {
        out[id].draft = value.body;
        out[id].noteFields = value;
      } else (out[id].buffers ??= {})[kind] = value;
    }
    return out;
  }

  const apply = require("../../application/updateProfile.cjs")(
    {
      saveIdentity({ id, name, phone, birth, email, at }) {
        const paused =
          contact(id) !== email && !!get("SELECT 1 FROM plans WHERE id=?", id);
        if (paused) {
          run("UPDATE plans SET active=0 WHERE id=?", id);
          run(
            "UPDATE invites SET state='Cancelado',expires=0 WHERE id=? AND kind!='QR' AND expires>? AND state!='Respondido'",
            id,
            at,
          );
        }
        contacts
          .prepare("INSERT OR REPLACE INTO identity VALUES(?,?,?,?)")
          .run(id, name.trim(), phone, birth);
        contacts
          .prepare("INSERT OR REPLACE INTO contacts VALUES(?,?)")
          .run(id, email);
        return { id, paused };
      },
      saveHistory: ({ id, reason, background, goals, next }) =>
        run(
          "INSERT OR REPLACE INTO histories VALUES(?,?,?,?,?)",
          id,
          reason,
          background,
          goals,
          next,
        ),
      saveNote: ({ id, at, body, path, day }) =>
        run(
          "INSERT INTO notes(id,at,body,path,sessionDay) VALUES(?,?,?,?,?)",
          id,
          at,
          body,
          JSON.stringify(path),
          day || null,
        ).lastInsertRowid,
      savePDF: ({ id, title, at, content }) =>
        run("INSERT INTO documents VALUES(?,?,?,?)", id, title, at, content)
          .lastInsertRowid,
    },
    randomUUID,
    (base64) => Buffer.from(base64, "base64"),
  );
  // Keep the receipt and its record in the same SQLite transaction.
  for (const connection of [contacts, db])
    connection.exec(
      "CREATE TABLE IF NOT EXISTS receipts(requestId TEXT PRIMARY KEY, digest TEXT NOT NULL, result TEXT NOT NULL)",
    );
  const digest = (data) =>
    createHash("sha256").update(JSON.stringify(data)).digest("hex");
  const update = localChart({
    known,
    archived,
    apply,
    note(id, num) {
      const original = get(
        "SELECT body FROM notes WHERE id=? AND rowid=?",
        id,
        num,
      );
      if (!original) return;
      return (
        get(
          "SELECT version,body FROM corrections WHERE id=? AND note=? ORDER BY version DESC LIMIT 1",
          id,
          num,
        ) ?? { version: 0, body: original.body }
      );
    },
    correct: (id, note, { version, at }, body, reason) =>
      run(
        "INSERT INTO corrections VALUES(?,?,?,?,?,?)",
        id,
        note,
        version,
        at,
        body,
        reason,
      ),
    clear: (id, kind) =>
      run("DELETE FROM drafts WHERE id=? AND kind=?", id, kind),
    draft: (id, kind, clean) =>
      run(
        "INSERT OR REPLACE INTO drafts VALUES(?,?,?)",
        id,
        kind,
        JSON.stringify(clean),
      ),
    therapy: (id, value) =>
      run(
        "INSERT OR REPLACE INTO therapy VALUES(?,?)",
        id,
        JSON.stringify(value),
      ),
    hasOpenSessions: (id, at) =>
      get(
        "SELECT 1 FROM sessions WHERE id=? AND removed IS NULL AND start+minutes*60000>?",
        id,
        at,
      ),
    archive: (id, value, at) =>
      value
        ? run("INSERT OR IGNORE INTO archived VALUES(?,?)", id, at)
        : run("DELETE FROM archived WHERE id=?", id),
    transaction(identity, work) {
      const connection = identity ? contacts : db;
      connection.exec("BEGIN IMMEDIATE");
      try {
        const result = work({
          read(requestId, data) {
            const prior = connection
              .prepare("SELECT digest,result FROM receipts WHERE requestId=?")
              .get(requestId);
            return (
              prior && {
                matches: prior.digest === digest(data),
                result: JSON.parse(prior.result),
              }
            );
          },
          save: (requestId, data, result) =>
            connection
              .prepare("INSERT INTO receipts VALUES(?,?,?)")
              .run(requestId, digest(data), JSON.stringify(result)),
        });
        connection.exec(result ? "COMMIT" : "ROLLBACK");
        return result;
      } catch (error) {
        connection.exec("ROLLBACK");
        throw error;
      }
    },
  });
  return {
    known,
    archived,
    sidebarRows() {
      const hidden = new Set(
        db
          .prepare("SELECT id FROM archived")
          .all()
          .map((r) => r.id),
      );
      return contacts
        .prepare("SELECT id, name FROM identity ORDER BY rowid")
        .all()
        .map((row) => ({ ...row, archived: hidden.has(row.id) }));
    },
    directory() {
      const rows = this.sidebarRows();
      const drafts = db.prepare("SELECT id, kind FROM drafts").all();
      const summaries = Object.fromEntries(rows.map((r) => [r.id, r]));
      for (const { id, kind } of drafts) {
        if (summaries[id])
          summaries[id][kind === "note" ? "hasNoteDraft" : "hasBuffer"] = true;
      }
      for (const { id } of db.prepare("SELECT DISTINCT id FROM notes").all())
        if (summaries[id]) summaries[id].hasNotes = true;
      return summaries;
    },
    duplicates(fields, id) {
      const rows = contacts
        .prepare(
          "SELECT id,name,phone,email FROM identity LEFT JOIN contacts USING(id)",
        )
        .all();
      return require("../../domain/identity.cjs").duplicateFields(
        rows,
        fields,
        id,
      );
    },
    profiles,
    update,
    file: (id, num) =>
      get("SELECT content FROM documents WHERE id=? AND rowid=?", id, num)
        ?.content,
  };
};
