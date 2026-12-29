import test from "node:test";
import assert from "node:assert/strict";
import identity from "../src/domain/identity.cjs";
import updateProfile from "../src/application/updateProfile.cjs";
const at = Date.parse("2026-03-02T01:00:00Z");
const save = updateProfile(
  { saveIdentity: (data) => data },
  () => "abc",
  null,
  () => at,
);
test("alta con solo nombre, sin números o símbolos como único contenido", () => {
  const result = save({ action: "create", name: "  Á  " });
  assert.equal(result.name, "Á");
  for (const key of ["phone", "birth", "email"]) assert.equal(result[key], "");
  for (const name of ["   ", "123", "!? 44", null])
    assert.equal(save({ action: "create", name }), undefined);
});
test("alta y edición validan teléfono y fecha usando el día uruguayo", () => {
  for (const action of ["create", "personal"]) {
    const fields = {
      action,
      id: "a",
      name: "María",
      email: "",
      birth: "2024-02-29",
      phone: "+598 (99) 123-456",
    };
    assert.ok(save(fields));
    for (const birth of ["2025-02-29", "2026-03-02", "2026-04-31", "hola"])
      assert.equal(save({ ...fields, birth }), undefined);
    for (const phone of ["123", "123456a7", "1234567890123456", "123+4567"])
      assert.equal(save({ ...fields, phone }), undefined);
    assert.ok(save({ ...fields, birth: "2026-03-01" }));
  }
});
test("coincidencias de nombre, correo y teléfono excluyen la propia ficha y vacíos", () => {
  const cases = [
    {
      id: "a",
      name: "María José",
      email: "test@example.com",
      phone: "099 123 456",
    },
  ];
  const fields = {
    name: " maria   JOSE ",
    email: "TEST@example.com",
    phone: "+59899123456",
  };
  assert.deepEqual(identity.duplicateFields(cases, fields), [
    "name",
    "email",
    "phone",
  ]);
  assert.deepEqual(identity.duplicateFields(cases, fields, "a"), []);
  assert.deepEqual(identity.duplicateFields([{}], {}), []);
});
