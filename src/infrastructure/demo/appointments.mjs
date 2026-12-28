import fixtures from "./fixtures.cjs";
import { directory as names } from "./directory.mjs";
const { cases } = fixtures;
export const demoAppointments = {
  async forDay(date) {
    if (date !== "2026-12-22") return [];
    return cases.map(({ id, time }) => ({
      time,
      patient: { id, name: names[id] },
    }));
  },
};
