import { isDeepStrictEqual } from "node:util";
import { model } from "./model.mjs";
import { questions, options } from "../../domain/questions.mjs";

export async function installModel(db) {
  const existing = await db.listCollections().toArray();
  for (const [name, { validator }] of Object.entries(model)) {
    const prior = existing.find((c) => c.name === name);
    if (
      prior &&
      (!isDeepStrictEqual(prior.options?.validator, validator) ||
        (prior.options.validationLevel ?? "strict") !== "strict" ||
        (prior.options.validationAction ?? "error") !== "error")
    )
      throw Error(
        "Modelo incompatible en " +
          name +
          ". Hace falta una migración explícita.",
      );
  }
  for (const [name, { validator, indexes }] of Object.entries(model)) {
    if (!existing.some((c) => c.name === name))
      await db.createCollection(name, {
        validator,
        validationLevel: "strict",
        validationAction: "error",
      });
    if (indexes.length)
      await db.collection(name).createIndexes(structuredClone(indexes));
  }
  const catalog = db.collection("questionnaires"),
    key = { code: "PHQ-9", version: 1 };
  await catalog.updateOne(
    key,
    { $setOnInsert: { questions, options } },
    { upsert: true },
  );
  const saved = await catalog.findOne(key);
  if (
    !isDeepStrictEqual(saved.questions, questions) ||
    !isDeepStrictEqual(saved.options, options)
  )
    throw Error("El cuestionario cambió. Registrá una nueva versión.");
  return saved._id;
}
