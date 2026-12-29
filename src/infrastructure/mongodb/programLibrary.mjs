export async function seedProgramLibrary(db, items) {
  for (const { id, ...payload } of items) {
    await db.collection("web_program_library").updateOne(
      { _id: id },
      { $setOnInsert: { payload, updated: Date.now() } },
      { upsert: true },
    );
  }
}
