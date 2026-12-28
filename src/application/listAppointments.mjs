/**
 * @param {{forDay(date: string): Promise<Array<{time:string, patient:{id:string,name:string}}>>}} repository
 * @param {string} date Fecha local en Montevideo (AAAA-MM-DD).
 */
export async function listAppointments(repository, date) {
  const appointments = await repository.forDay(date);
  return [...appointments].sort((a, b) => a.time.localeCompare(b.time));
}
