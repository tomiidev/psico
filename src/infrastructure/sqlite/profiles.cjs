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
  function profiles() {
    const out = {};
    for (const r of contacts.prepare("SELECT * FROM identity").all())
      out[r.id] = r;
    for (const r of db.prepare("SELECT * FROM histories").all())
      (out[r.id] ??= {}).clinical = r;
    const edits = new Map();
    for (const { id, note, ...edit } of db
      .prepare("SELECT * FROM corrections ORDER BY version")
      .all()) {
      const key = id + ":" + note;
      if (!edits.has(key)) edits.set(key, []);
      edits.get(key).push(edit);
    }
    for (const { id, num, at, body, path, sessionDay } of db
      .prepare("SELECT rowid AS num,* FROM notes ORDER BY rowid DESC")
      .all())
      ((out[id] ??= {}).notes ??= []).push({
        num,
        at,
        original: body,
        corrections: edits.get(id + ":" + num) ?? [],
        body: edits.get(id + ":" + num)?.at(-1)?.body ?? body,
        path: JSON.parse(path),
        sessionDay,
      });
    for (const { id, num, title, at } of db
      .prepare(
        "SELECT rowid AS num,id,title,at FROM documents ORDER BY rowid DESC",
      )
      .all())
      ((out[id] ??= {}).docs ??= []).push({ num, title, at });
    for (const { id, email } of contacts
      .prepare("SELECT * FROM contacts")
      .all())
      (out[id] ??= {}).email = email;
    for (const { id } of db.prepare("SELECT id FROM archived").all())
      if (out[id]) out[id].archived = true;
    for (const { id, kind, content } of db
      .prepare("SELECT * FROM drafts")
      .all()) {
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
  function persist(data) {
    const { id, action, kind, value, body, reason, note, version } = data;
    if (action === "correct") {
      if (
        !Number.isSafeInteger(note) ||
        !Number.isSafeInteger(version) ||
        typeof body !== "string" ||
        !body.trim() ||
        body.length > 30000 ||
        typeof reason !== "string" ||
        !reason.trim() ||
        reason.length > 500
      )
        return;
      const original = get(
        "SELECT body FROM notes WHERE id=? AND rowid=?",
        id,
        note,
      );
      const last = get(
        "SELECT version,body FROM corrections WHERE id=? AND note=? ORDER BY version DESC LIMIT 1",
        id,
        note,
      );
      if (
        !original ||
        version !== (last?.version ?? 0) ||
        body === (last?.body ?? original.body)
      )
        return;
      const at = Date.now();
      run(
        "INSERT INTO corrections VALUES(?,?,?,?,?,?)",
        id,
        note,
        version + 1,
        at,
        body,
        reason.trim(),
      );
      return { at, version: version + 1 };
    }
    if (action === "draft") {
      const fields = {
        note: ["body", "first", "last", "noteDay"],
        clinical: ["reason", "background", "goals", "next"],
        personal: ["name", "email", "phone", "birth"],
      };
      if (
        !Object.hasOwn(fields, kind) ||
        !value ||
        typeof value !== "object" ||
        Array.isArray(value)
      )
        return;
      const clean = {};
      for (const field of fields[kind]) {
        const text = value[field] ?? "";
        if (
          typeof text !== "string" ||
          text.length > (field === "body" ? 30000 : 10000)
        )
          return;
        clean[field] = text;
      }
      if (kind === "note" && !Object.values(clean).some(Boolean))
        run("DELETE FROM drafts WHERE id=? AND kind=?", id, kind);
      else
        run(
          "INSERT OR REPLACE INTO drafts VALUES(?,?,?)",
          id,
          kind,
          JSON.stringify(clean),
        );
      return { id };
    }
    const result = apply(data);
    if (result && ["note", "clinical", "personal"].includes(action))
      run("DELETE FROM drafts WHERE id=? AND kind=?", id, action);
    return result;
  }
  function update(data) {
    if (data.action === "archive" || data.action === "reactivate") {
      if (!known(data.id)) return;
      if (data.action === "archive") {
        if (
          get(
            "SELECT 1 FROM sessions WHERE id=? AND removed IS NULL AND start+minutes*60000>?",
            data.id,
            Date.now(),
          )
        )
          return;
        run("INSERT OR IGNORE INTO archived VALUES(?,?)", data.id, Date.now());
      } else run("DELETE FROM archived WHERE id=?", data.id);
      return { id: data.id, archived: archived(data.id) };
    }
    if (data.action !== "create" && archived(data.id)) return;
    if (data.requestId === undefined) return persist(data);
    const { requestId, action } = data;
    if (
      typeof requestId !== "string" ||
      !/^[a-f0-9-]{36}$/.test(requestId) ||
      !["create", "note", "document", "correct"].includes(action)
    )
      return;
    const connection = action === "create" ? contacts : db;
    const digest = createHash("sha256")
      .update(JSON.stringify(data))
      .digest("hex");
    connection.exec("BEGIN IMMEDIATE");
    try {
      const prior = connection
        .prepare("SELECT digest,result FROM receipts WHERE requestId=?")
        .get(requestId);
      if (prior) {
        connection.exec("ROLLBACK");
        return prior.digest === digest ? JSON.parse(prior.result) : undefined;
      }
      const result = persist(data);
      if (result)
        connection
          .prepare("INSERT INTO receipts VALUES(?,?,?)")
          .run(requestId, digest, JSON.stringify(result));
      connection.exec(result ? "COMMIT" : "ROLLBACK");
      return result;
    } catch (error) {
      connection.exec("ROLLBACK");
      throw error;
    }
  }
  return {
    known,
    archived,
    profiles,
    update,
    file: (id, num) =>
      get("SELECT content FROM documents WHERE id=? AND rowid=?", id, num)
        ?.content,
  };
};
