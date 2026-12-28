import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { TOTP } from "otpauth";
import accessModule from "../src/infrastructure/http/access.cjs";

test("acceso profesional exige ambos factores, limita intentos y vence a los 30 minutos", async () => {
  const { password, account } = await accessModule.enroll();
  let time = 1800000000000;
  const auth = accessModule.access(account, () => time);
  const otp = new TOTP({ secret: account.secret });
  const code = otp.generate({ timestamp: time });
  async function login(password, code) {
    const req = Readable.from([
      new URLSearchParams({ password, code }).toString(),
    ]);
    req.headers = { "content-type": "application/x-www-form-urlencoded" };
    req.url = "/login";
    let result;
    await auth.submit(req, {
      writeHead(status, headers) {
        result = { status, cookie: headers["Set-Cookie"]?.split(";")[0] };
        return { end() {} };
      },
    });
    return result;
  }
  assert.equal((await login("incorrecta", code)).status, 401);
  assert.equal((await login(password, "inválido")).status, 401);
  const { cookie, status } = await login(password, code);
  assert.equal(status, 303);
  const req = { headers: { cookie } };
  assert.ok(auth.valid(req));
  for (let i = 0; i < 5; i++)
    assert.equal((await login(password, code)).status, 401);
  assert.equal((await login(password, code)).status, 429);
  time += 1800000;
  assert.ok(!auth.valid(req));
  assert.equal(
    (await login(password, otp.generate({ timestamp: time }))).status,
    303,
  );
  assert.ok(!auth.valid(req));
});
