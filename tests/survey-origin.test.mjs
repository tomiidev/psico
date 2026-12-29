import test from "node:test";
import assert from "node:assert/strict";
import { origin } from "../src/infrastructure/mongodb/cloud.mjs";

test("Las encuestas de producción usan el dominio público y las pruebas se mantienen aisladas", (t) => {
  const previous = process.env;
  process.env = {
    ...previous,
    VERCEL_ENV: "production",
    PULSO_URL: "http://127.0.0.1:3178",
  };
  t.after(() => {
    process.env = previous;
  });
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  assert.equal(origin(), "https://psico-sepia.vercel.app");
  process.env.VERCEL_PROJECT_PRODUCTION_URL = "pulso.example.org";
  assert.equal(origin(), "https://pulso.example.org");
  process.env.PULSO_URL = "https://consultorio.example.org/";
  assert.equal(origin(), "https://consultorio.example.org");
  process.env.VERCEL_ENV = "development";
  process.env.PULSO_URL = "http://127.0.0.1:3178";
  assert.equal(origin(), process.env.PULSO_URL);
});
