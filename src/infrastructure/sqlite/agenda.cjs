const { randomUUID } = require("node:crypto");

module.exports = function agenda(db, run, get, seedDemo) {
  db.exec(`CREATE TABLE IF NOT EXISTS sessions(
 num INTEGER PRIMARY KEY,id TEXT NOT NULL,start INTEGER NOT NULL,minutes INTEGER NOT NULL,
 series TEXT,seq INTEGER,period INTEGER,removed TEXT);
 CREATE INDEX IF NOT EXISTS byStart ON sessions(start);
 CREATE TABLE IF NOT EXISTS calendar_version(version INTEGER NOT NULL)`);
  if (
    !db
      .prepare("PRAGMA table_info(sessions)")
      .all()
      .some((c) => c.name === "attendance")
  )
    db.exec("ALTER TABLE sessions ADD COLUMN attendance TEXT");
  if (!get("SELECT version FROM calendar_version")) {
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const c of seedDemo ? require("../demo/fixtures.cjs").cases : [])
        run(
          "INSERT INTO sessions(id,start,minutes) VALUES(?,?,50)",
          c.id,
          Date.parse("2026-12-22T" + c.time + ":00-03:00"),
        );
      run("INSERT INTO calendar_version VALUES(1)");
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  const version = () => get("SELECT version FROM calendar_version").version;
  const list = () => ({
    version: version(),
    rows: db
      .prepare("SELECT * FROM sessions WHERE removed IS NULL ORDER BY start")
      .all(),
  });

  const plan = require("../../application/planSessions.cjs")(
    {
      version,
      active: () => list().rows,
      removed: (undo, id) =>
        db
          .prepare("SELECT * FROM sessions WHERE removed=? AND id=?")
          .all(undo, id),
      find: (id, num) =>
        get(
          "SELECT * FROM sessions WHERE id=? AND num=? AND removed IS NULL",
          id,
          num,
        ),
      following: (first) =>
        db
          .prepare(
            "SELECT * FROM sessions WHERE series=? AND seq>=? AND removed IS NULL ORDER BY seq",
          )
          .all(first.series, first.seq),
    },
    randomUUID,
  );
  function persist(id, rows, cancelKey) {
    if (cancelKey) {
      for (const row of rows)
        run("UPDATE sessions SET removed=? WHERE num=?", cancelKey, row.num);
    } else {
      for (const row of rows) {
        const { num, start, minutes, series, seq, period } = row;
        if (num)
          run(
            "UPDATE sessions SET start=?,minutes=?,series=?,period=?,removed=NULL,attendance=? WHERE num=?",
            start,
            minutes,
            series,
            period,
            row.attendance ?? null,
            num,
          );
        else
          run(
            "INSERT INTO sessions(id,start,minutes,series,seq,period) VALUES(?,?,?,?,?,?)",
            id,
            start,
            minutes,
            series,
            seq,
            period,
          );
      }
    }
    run("UPDATE calendar_version SET version=version+1");
  }
  function change(command) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const { rows, cancelKey, error, conflict } = plan(command);
      if (error) {
        db.exec("ROLLBACK");
        return { error, conflict, ...list() };
      }
      persist(command.id, rows, cancelKey);
      db.exec("COMMIT");
      return { ...list(), undo: cancelKey, affected: rows.length };
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  return { list, change };
};
