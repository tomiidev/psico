export function summarizeResults(results) {
  return Object.fromEntries(
    Object.entries(results).map(([id, records]) => [
      id,
      {
        recent: records
          .slice(-2)
          .map(({ at, total, key }) => ({ at, total, key })),
        reviewed: records.every((r) => r.reviewed),
        check: records.some((r) => r.answers[8] > 0),
      },
    ]),
  );
}
