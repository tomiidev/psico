const { fork } = require("node:child_process");
const { once } = require("node:events");
const fs = require("node:fs");
const { join } = require("node:path");

async function run(name) {
  const url = (name === "production" ? "https" : "http") + "://127.0.0.1:3099";
  let cert;
  if (name === "production") {
    cert = fs.mkdtempSync(join(require("node:os").tmpdir(), "pulso-tls-"));
    require("node:child_process").execFileSync(
      "pwsh",
      ["-NoProfile", "-File", "scripts/local-cert.ps1", "-Directory", cert],
      { windowsHide: true },
    );
  }
  const credentials =
    name === "production"
      ? await require("../src/infrastructure/http/access.cjs").enroll()
      : null;
  let key;
  if (cert) {
    key = require("node:crypto").randomBytes(32);
    fs.writeFileSync(join(cert, "master.key"), key);
    fs.writeFileSync(
      join(cert, "access.json"),
      require("../src/infrastructure/vault.cjs").seal(credentials.account, key),
    );
  }
  const server = fork("scripts/pulso.cjs", ["start"], {
    env: {
      ...process.env,
      PORT: "3099",
      PULSO_TEST: name === "production" ? "production" : "1",
      PULSO_TEST_TLS: cert,
    },
  });
  try {
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error("Servidor detenido");
      if (
        cert
          ? await new Promise((resolve) => {
              require("node:https")
                .get(
                  url,
                  { ca: fs.readFileSync(join(cert, "localhost.crt")) },
                  (res) => {
                    res.resume();
                    resolve(res.statusCode === 303);
                  },
                )
                .on("error", () => resolve(false));
            })
          : (await fetch(url).catch(() => null))?.ok
      )
        break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const test = fork("tests/integration/" + name + "-test.cjs", [], {
      env: {
        ...process.env,
        PULSO_NEXT_TEST: url,
        PULSO_CREDENTIALS: JSON.stringify(credentials),
        ...(cert ? { NODE_EXTRA_CA_CERTS: join(cert, "localhost.crt") } : {}),
      },
    });
    if ((await once(test, "exit"))[0] !== 0) throw Error(name);
    if (cert) {
      const assert = require("node:assert/strict");
      const db = require("../src/infrastructure/vault.cjs").database(
        join(cert, "production"),
        "auditoria",
        key,
        true,
      );
      try {
        const events = db.prepare("SELECT * FROM events").all();
        assert.ok(
          events.some(
            (e) =>
              e.operation === "POST profile.create" &&
              e.status === 200 &&
              e.record,
          ),
        );
        assert.ok(
          events.some((e) => e.operation === "POST logout" && e.status === 303),
        );
        assert.ok(
          events.some(
            (e) => e.operation === "GET profiles" && e.status === 401,
          ),
        );
        assert.ok(!JSON.stringify(events).includes("Ficha de prueba"));
        assert.ok(
          fs
            .readdirSync(join(cert, "backups"))
            .some((file) => !file.endsWith(".partial")),
        );
        console.log("OK auditoría y copia inicial de producción");
      } finally {
        db.close();
      }
    }
  } finally {
    if (server.exitCode === null) {
      server.send("shutdown");
      await once(server, "exit");
    }
    if (cert) fs.rmSync(cert, { recursive: true });
  }
}

(async () => {
  for (const name of [
    "production",
    "directory",
    "calendar",
    "profile",
    "relations",
    "mobile",
  ])
    await run(name);
})();
