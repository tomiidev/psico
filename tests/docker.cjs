const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const fs = require("node:fs");
const { randomBytes, randomUUID } = require("node:crypto");
const https = require("node:https");
const assert = require("node:assert/strict");
const { TOTP } = require("otpauth");
const { enroll } = require("../src/infrastructure/http/access.cjs");
const { seal } = require("../src/infrastructure/vault.cjs");

(async () => {
  const project = "pulso-test-" + randomUUID();
  const dir = fs.mkdtempSync(
    join(require("node:os").tmpdir(), "pulso-docker-"),
  );
  const file = join(dir, "access.json");
  const compose = (...args) =>
    execFileSync(
      "docker",
      ["compose", "-f", "compose.yaml", "-p", project, ...args],
      {
        env: { ...process.env, PULSO_PORT:"13443", PULSO_KEYS_DIR: dir, PULSO_ACCOUNT_FILE: file },
        windowsHide: true,
        stdio: "inherit",
      },
    );
  let started = false;
  try {
    execFileSync(
      "pwsh",
      ["-NoProfile", "-File", "scripts/local-cert.ps1", "-Directory", dir],
      { windowsHide: true },
    );
    const key = randomBytes(32);
    const { account, password } = await enroll();
    fs.writeFileSync(join(dir, "master.key"), key);
    fs.writeFileSync(file, seal(account, key));
    const ca = fs.readFileSync(join(dir, "localhost.crt"));
    const origin = "https://127.0.0.1:13443";
    const request = (path, body, cookie = "") =>
      new Promise((resolve, reject) => {
        const req = https.request(
          origin + path,
          {
            ca,
            agent: false,
            method: body ? "POST" : "GET",
            headers: {
              origin,
              cookie,
              "Content-Type":
                path === "/login"
                  ? "application/x-www-form-urlencoded"
                  : "application/json",
            },
          },
          (res) => {
            let text = "";
            res.on("data", (chunk) => (text += chunk));
            res.on("end", () =>
              resolve({
                text,
                status: res.statusCode,
                cookie: res.headers["set-cookie"]?.[0].split(";")[0],
              }),
            );
          },
        );
        req.on("error", reject);
        req.end(body);
      });
    const login = async () => {
      if (Date.now() % 30000 > 27000)
        await new Promise((resolve) => setTimeout(resolve, 3100));
      const code = new TOTP({ secret: account.secret }).generate();
      const auth = await request(
        "/login",
        new URLSearchParams({ password, code }).toString(),
      );
      assert.equal(auth.status, 303);
      return auth.cookie;
    };
    started = true;
    const up = () =>
      compose("up", "--wait", "--wait-timeout", "90", "--no-build");
    up();
    const cookie = await login();
    const result = await request(
      "/profile",
      JSON.stringify({
        action: "create",
        name: "Paciente temporal",
        phone: "",
        birth: "",
        email: "",
      }),
      cookie,
    );
    assert.equal(result.status, 200);
    const { id } = JSON.parse(result.text);
    compose("stop");
    up();
    assert.equal((await request("/profiles", null, cookie)).status, 401);
    const profiles = await request("/profiles", null, await login());
    assert.equal(JSON.parse(profiles.text)[id].name, "Paciente temporal");
    console.log(
      "OK HTTPS, inicio de sesión, alta, persistencia y revocación al reiniciar Docker",
    );
  } catch (error) {
    if (started) compose("logs","--tail","30","pulso");
    throw error;
  } finally {
    if (started) compose("down", "--volumes");
    fs.rmSync(dir, { recursive: true });
  }
})();
