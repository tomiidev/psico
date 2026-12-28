const path = require("node:path");
const { master, root, database } = require("../src/infrastructure/vault.cjs");
const { backup, restore } = require("../src/infrastructure/operations.cjs");
const [command, source, target] = process.argv.slice(2);
const key = master();
if (command === "backup") {
  console.log(backup(root, source || path.resolve(root, "../backups"), key));
} else if (command === "restore" && source && target) {
  restore(path.resolve(source), path.resolve(target), key);
  console.log("Copia verificada y restaurada en", target);
} else if (command === "audit") {
  const db = database(root, "auditoria", key, true);
  try {
    console.table(
      db
        .prepare(
          "SELECT datetime(at/1000,'unixepoch') AS UTC, actor, operation, record, status FROM events ORDER BY rowid DESC LIMIT 50",
        )
        .all(),
    );
  } finally {
    db.close();
  }
} else throw Error("Uso: npm run restore -- <copia> <directorio nuevo>");
