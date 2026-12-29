import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import accessModule from "../src/infrastructure/http/access.cjs";

test("acceso profesional exige usuario y contraseña, limita intentos y vence a las 24 horas", async () => {
  const { password, account } = await accessModule.enroll();
  const username = account.username;
  let time = 1800000000000;
  const auth = accessModule.access(account, () => time);
  async function login(password, username) {
    const req = Readable.from([
      new URLSearchParams({ password, username }).toString(),
    ]);
    req.headers = { "content-type": "application/x-www-form-urlencoded" };
    req.url = "/login";
    let result;
    await auth.submit(req, {
      writeHead(status, headers) {
        if (status === 303)
          assert.match(headers["Set-Cookie"], /Max-Age=86400(?:;|$)/);
        result = { status, cookie: headers["Set-Cookie"]?.split(";")[0] };
        return { end() {} };
      },
    });
    return result;
  }
  assert.equal((await login("incorrecta", username)).status, 401);
  assert.equal((await login(password, "inválido")).status, 401);
  const { cookie, status } = await login(password, username);
  assert.equal(status, 303);
  const req = { headers: { cookie } };
  assert.ok(auth.valid(req));
  for (let i = 0; i < 5; i++)
    assert.equal((await login("incorrecta", username)).status, 401);
  assert.equal((await login(password, username)).status, 429);
  time += 86_399_999;
  assert.ok(auth.valid(req));
  time += 1;
  assert.ok(!auth.valid(req));
  assert.equal((await login(password, username)).status, 303);
  assert.ok(!auth.valid(req));
});

test("las cuentas anteriores mantienen su contraseña y las nuevas admiten otro usuario", async () => {
  const { password, account } = await accessModule.enroll("Tomas");
  const legacy = { salt: account.salt, hash: account.hash, secret: "anterior" };
  const form = new URLSearchParams({ password });
  assert.equal(await accessModule.verify(account, form), false);
  form.set("username", "profesional");
  assert.equal(await accessModule.verify(legacy, form), true);
  assert.equal(await accessModule.verify(account, form), false);
  form.set("username", "Tomas");
  assert.equal(await accessModule.verify(account, form), true);
});
