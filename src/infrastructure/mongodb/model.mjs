// Model v1. Patient codes are public identifiers, never database references.
const oid = { bsonType: "objectId" },
  date = { bsonType: "date" },
  bool = { bsonType: "bool" },
  binary = { bsonType: "binData" };
const text = (maxLength, minLength = 0) => ({
  bsonType: "string",
  maxLength,
  minLength,
});
const integer = (minimum = 0, maximum = 2147483647) => ({
  bsonType: ["int", "long"],
  minimum,
  maximum,
});
const list = (items, minItems, maxItems = minItems) => ({
  bsonType: "array",
  items,
  minItems,
  maxItems,
});
const choice = (...values) => ({ enum: values });
const civil = { ...text(10, 10), pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" };
const period = choice(7, 14, 28);
function object(required, optional = {}) {
  return {
    bsonType: "object",
    additionalProperties: false,
    required: Object.keys(required),
    properties: { ...required, ...optional },
  };
}
const index = (name, key, options = {}) => ({ name, key, ...options });
const unique = (name, key, options = {}) =>
  index(name, key, { unique: true, ...options });
const pair = { professionalId: 1, patientId: 1 };
const owner = { professionalId: oid, patientId: oid };
const timeline = (field) =>
  index("patient_timeline", { ...pair, [field]: -1, _id: -1 });
const perPatient = unique("one_per_patient", pair);
const version = integer(1);
function define(required, optional = {}, indexes = [], conditions = []) {
  const schema = { $jsonSchema: object({ _id: oid, ...required }, optional) };
  return {
    validator: conditions.length ? { $and: [schema, ...conditions] } : schema,
    indexes,
  };
}
export const model = {
  professionals: define({
    name: text(90, 1),
    timezone: choice("America/Montevideo"),
    createdAt: date,
  }),
  patients: define(
    {
      code: { ...text(32), pattern: "^PAC-[A-Z0-9]+$" },
      name: text(90, 1),
      searchName: text(180, 1),
      createdAt: date,
      updatedAt: date,
    },
    { phone: text(40), birth: civil, email: text(254, 1) },
    [
      unique("patient_code", { code: 1 }),
      index("patient_name", { searchName: 1 }),
    ],
  ),
  // This relation also assigns the chart to a professional.
  charts: define(
    {
      ...owner,
      openedAt: date,
      updatedAt: date,
      version,
      origin: choice("demo", "consultation"),
    },
    {
      reason: text(10000),
      background: text(10000),
      goals: text(10000),
      next: text(10000),
    },
    [perPatient, index("patient_assignments", { patientId: 1 })],
  ),
  notes: define(
    {
      ...owner,
      createdAt: date,
      body: text(30000, 1),
      origin: choice("demo", "consultation"),
    },
    { sessionDay: civil, sessionId: oid, path: list(text(300, 1), 2, 3) },
    [
      timeline("createdAt"),
      index(
        "sequence_days",
        { ...pair, sessionDay: -1 },
        { partialFilterExpression: { path: { $exists: true } } },
      ),
    ],
    [
      {
        $or: [
          { origin: "demo" },
          { path: { $exists: false } },
          { path: { $size: 2 } },
        ],
      },
    ],
  ),
  documents: define(
    {
      ...owner,
      num: integer(1),
      title: text(200, 1),
      createdAt: date,
      content: binary,
    },
    {},
    [timeline("createdAt"), unique("file_number", { ...pair, num: 1 })],
    [{ $expr: { $lte: [{ $binarySize: "$content" }, 5242880] } }],
  ),
  calendars: define(
    { professionalId: oid, version, nextNumber: integer(1) },
    {},
    [unique("professional_calendar", { professionalId: 1 })],
  ),
  sessions: define(
    {
      ...owner,
      num: integer(1),
      start: date,
      minutes: integer(10, 240),
      state: choice("scheduled", "cancelled"),
    },
    {
      series: object({ id: text(64, 1), seq: integer(0, 51), period }),
      cancellation: object({ key: text(64, 1), at: date }),
    },
    [
      unique("session_number", { professionalId: 1, num: 1 }),
      index("daily_agenda", { professionalId: 1, state: 1, start: 1 }),
      index("patient_agenda", { ...pair, state: 1, start: 1 }),
      unique(
        "series_order",
        { professionalId: 1, "series.id": 1, "series.seq": 1 },
        { partialFilterExpression: { series: { $exists: true } } },
      ),
      index(
        "undo",
        { professionalId: 1, "cancellation.key": 1 },
        { partialFilterExpression: { cancellation: { $exists: true } } },
      ),
    ],
    [
      {
        $or: [
          { state: "cancelled", cancellation: { $exists: true } },
          { state: "scheduled", cancellation: { $exists: false } },
        ],
      },
    ],
  ),
  plans: define(
    {
      ...owner,
      active: bool,
      live: bool,
      period,
      remind: bool,
      due: date,
      updatedAt: date,
    },
    {},
    [perPatient, index("due_plans", { active: 1, live: 1, due: 1 })],
  ),
  questionnaires: define(
    {
      code: text(32, 1),
      version,
      questions: list(text(500, 1), 9),
      options: list(text(100, 1), 4),
    },
    {},
    [unique("questionnaire_version", { code: 1, version: 1 })],
  ),
  invitations: define(
    {
      ...owner,
      questionnaireId: oid,
      kind: choice("QR", "Email", "Simulación"),
      createdAt: date,
      expiresAt: date,
      tokenHash: { ...text(64, 64), pattern: "^[0-9a-f]{64}$" },
      state: choice(
        "Pendiente",
        "Respondido",
        "Enviando",
        "Error de envío",
        "Verificar envío",
        "Cancelado",
        "Reemplazado",
        "Sin respuesta",
      ),
    },
    {
      planId: oid,
      remindAt: date,
      reminder: choice(
        "Enviando",
        "Enviado",
        "Error de envío",
        "Verificar envío",
      ),
      sealedToken: binary,
      response: object({
        at: date,
        answers: list(integer(0, 3), 9),
        total: integer(0, 27),
      }),
    },
    [
      unique("token_hash", { tokenHash: 1 }),
      timeline("createdAt"),
      index("outbox", { professionalId: 1, createdAt: -1 }),
      index(
        "due_reminders",
        { kind: 1, state: 1, remindAt: 1 },
        { partialFilterExpression: { remindAt: { $exists: true } } },
      ),
      index(
        "responses",
        { ...pair, "response.at": 1 },
        { partialFilterExpression: { response: { $exists: true } } },
      ),
    ],
    [
      { $expr: { $gt: ["$expiresAt", "$createdAt"] } },
      {
        $or: [
          { state: { $ne: "Respondido" }, response: { $exists: false } },
          {
            state: "Respondido",
            response: { $exists: true },
            remindAt: { $exists: false },
            sealedToken: { $exists: false },
            $expr: {
              $and: [
                { $eq: ["$response.total", { $sum: "$response.answers" }] },
                { $gte: ["$response.at", "$createdAt"] },
                { $lt: ["$response.at", "$expiresAt"] },
              ],
            },
          },
        ],
      },
    ],
  ),
  // Raw scores from imported/demo baselines. Submitted results live only in invitations.
  measurements: define(
    { ...owner, at: date, source: choice("demo", "import", "device") },
    { phq9: integer(0, 27), stabilityPercent: integer(0, 100) },
    [timeline("at"), unique("source_time", { ...pair, source: 1, at: 1 })],
    [
      {
        $or: [
          { phq9: { $exists: true } },
          { stabilityPercent: { $exists: true } },
        ],
      },
    ],
  ),
  reviews: define(
    { ...owner, reviewedAt: date },
    { lastInvitationId: oid, lastMeasurementId: oid },
    [timeline("reviewedAt")],
    [
      {
        $or: [
          { lastInvitationId: { $exists: true } },
          { lastMeasurementId: { $exists: true } },
        ],
      },
    ],
  ),
};
