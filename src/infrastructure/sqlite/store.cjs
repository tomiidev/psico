const {
  validPlan,
  validEmail,
  inviteExpiry,
} = require("../../domain/followup.cjs");
const { DatabaseSync } = require("node:sqlite");
const { randomBytes } = require("node:crypto");

const day = 86400000;
function createStore(
  base,
  dir = require("node:path").resolve(__dirname, "../../../storage/sqlite"),
  env = process.env,
  { seedDemo = false, key } = {},
) {
  if (dir) require("node:fs").mkdirSync(dir, { recursive: true });
  const open = (name) =>
    key
      ? require("../vault.cjs").database(dir, name, key)
      : new DatabaseSync(dir ? dir + "/" + name + ".sqlite" : ":memory:");
  const db = open("seguimientos"),
    contacts = open("directorio");
  contacts.exec(
    "CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY,email TEXT NOT NULL)",
  );
  db.exec(`CREATE TABLE IF NOT EXISTS plans(id TEXT PRIMARY KEY,due INTEGER,period INTEGER,remind INTEGER,active INTEGER,live INTEGER);
 CREATE TABLE IF NOT EXISTS invites(token TEXT PRIMARY KEY,id TEXT,kind TEXT,created INTEGER,expires INTEGER,state TEXT,remindAt INTEGER,reminder TEXT);
 CREATE TABLE IF NOT EXISTS routines(token TEXT PRIMARY KEY, payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS responses(token TEXT PRIMARY KEY,id TEXT,at INTEGER,answers TEXT,total INTEGER);
 CREATE TABLE IF NOT EXISTS program_templates(id TEXT PRIMARY KEY,payload TEXT NOT NULL,updated INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS program_assignments(token TEXT PRIMARY KEY,id TEXT,programId TEXT,payload TEXT NOT NULL,at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS program_responses(token TEXT PRIMARY KEY,at INTEGER,answers TEXT NOT NULL);
 UPDATE invites SET state='Verificar envío' WHERE state='Enviando';
 UPDATE invites SET reminder='Verificar envío' WHERE reminder='Enviando';`);
  if (
    !db
      .prepare("PRAGMA table_info(invites)")
      .all()
      .some((c) => c.name === "contactConsentAt")
  )
    db.exec("ALTER TABLE invites ADD COLUMN contactConsentAt INTEGER");
  if (
    !db
      .prepare("PRAGMA table_info(plans)")
      .all()
      .some((c) => c.name === "contactConsent")
  )
    db.exec(
      "ALTER TABLE plans ADD COLUMN contactConsent INTEGER NOT NULL DEFAULT 0",
    );
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const templateColumns = new Set(
    db
      .prepare("PRAGMA table_info(program_templates)")
      .all()
      .map((row) => row.name),
  );
  if (!templateColumns.has("approach"))
    db.exec(
      "ALTER TABLE program_templates ADD COLUMN approach TEXT NOT NULL DEFAULT 'Integrativo'",
    );
  if (!templateColumns.has("category"))
    db.exec(
      "ALTER TABLE program_templates ADD COLUMN category TEXT NOT NULL DEFAULT 'General'",
    );
  if (!templateColumns.has("source"))
    db.exec(
      "ALTER TABLE program_templates ADD COLUMN source TEXT NOT NULL DEFAULT 'custom'",
    );
  db.exec(
    "CREATE INDEX IF NOT EXISTS program_assignments_patient_at ON program_assignments(id,at DESC)",
  );
  const contact = (id) =>
    contacts.prepare("SELECT email FROM contacts WHERE id=?").get(id)?.email ||
    "";
  const { live, link, send } = require("../mail/transport.cjs")(base, env);
  const programSendEnabled = env.PULSO_SEND === "yes";
  const programLive = Boolean(
    programSendEnabled &&
    env.RESEND_API_KEY &&
    env.SMTP_FROM &&
    /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(env.PULSO_URL || ""),
  );
  const lookup = (key) => get("SELECT * FROM invites WHERE token=?", key);
  function issue(id, kind, now, remind = false) {
    const key = randomBytes(24).toString("base64url");
    run(
      "UPDATE invites SET state='Reemplazado',expires=0 WHERE id=? AND kind=? AND state!='Respondido' AND expires>?",
      id,
      kind,
      now,
    );
    run(
      "INSERT INTO invites(token,id,kind,created,expires,state,remindAt,reminder) VALUES(?,?,?,?,?,?,?,NULL)",
      key,
      id,
      kind,
      now,
      inviteExpiry(kind, now),
      kind === "QR" ? "Pendiente" : "Enviando",
      remind ? now + day : null,
    );
    return key;
  }
  function submit(token, answers, at = Date.now(), routine) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const item = lookup(token);
      if (!item || item.expires <= at || item.state === "Respondido") {
        db.exec("ROLLBACK");
        return false;
      }
      run(
        "INSERT INTO responses VALUES(?,?,?,?,?)",
        token,
        item.id,
        at,
        JSON.stringify(answers),
        answers.reduce((a, b) => a + b, 0),
      );
      run(
        "UPDATE invites SET state='Respondido',remindAt=NULL WHERE token=?",
        token,
      );
      if (routine)
        run("INSERT INTO routines VALUES(?,?)", token, JSON.stringify(routine));
      db.exec("COMMIT");
      return true;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function results(patientId) {
    const out = {};
    for (const r of db
      .prepare(
        "SELECT id,at,answers,total,payload FROM responses LEFT JOIN routines USING(token) " +
          (patientId ? "WHERE id=? " : "") +
          "ORDER BY at,responses.rowid",
      )
      .all(...(patientId ? [patientId] : [])))
      (out[r.id] ??= []).push({
        at: r.at,
        total: r.total,
        answers: JSON.parse(r.answers),
        ...(r.payload && { routine: JSON.parse(r.payload) }),
      });
    return out;
  }
  function plan({
    id,
    email,
    due,
    period,
    remind,
    active,
    confirmLive,
    contactConsent,
  }) {
    if (
      !validPlan(
        { email, due, period, active, remind, confirmLive, contactConsent },
        live,
      )
    )
      return false;
    if (contact(id) !== email || !active)
      run(
        "UPDATE invites SET expires=0,state='Cancelado' WHERE id=? AND kind!='QR' AND expires>? AND state!='Respondido'",
        id,
        Date.now(),
      );
    contacts
      .prepare("INSERT OR REPLACE INTO contacts VALUES(?,?)")
      .run(id, email);
    run(
      "INSERT OR REPLACE INTO plans(id,due,period,remind,active,live,contactConsent) VALUES(?,?,?,?,?,?,?)",
      id,
      due,
      period,
      +remind,
      +active,
      +live,
      +!!contactConsent,
    );
    if (!remind) run("UPDATE invites SET remindAt=NULL WHERE id=?", id);
    return true;
  }

  const tick = require("../../application/reminders.cjs")({
    live,
    send,
    lookup,
    issue,
    contact,
    settle: (field, key, state) =>
      run(
        "UPDATE invites SET " +
          field +
          "=? WHERE token=? AND " +
          field +
          "='Enviando'",
        state,
        key,
      ),
    duePlans: (now) =>
      db
        .prepare(
          "SELECT * FROM plans WHERE active=1 AND live=? AND due<=? AND (?=0 OR contactConsent=1)",
        )
        .all(+live, now, +live),
    planById: (id) => get("SELECT * FROM plans WHERE id=?", id),
    reschedule: (due, id) => run("UPDATE plans SET due=? WHERE id=?", due, id),
    reminders: (now) =>
      db
        .prepare(
          "SELECT token FROM invites WHERE kind=? AND state='Pendiente' AND remindAt<=? AND expires>?",
        )
        .all(live ? "Email" : "Simulación", now, now),
    claim: (token) =>
      run(
        "UPDATE invites SET remindAt=NULL,reminder='Enviando' WHERE token=? AND state='Pendiente' AND remindAt IS NOT NULL",
        token,
      ).changes,
  });
  function snapshot() {
    const plans = db.prepare("SELECT * FROM plans").all();
    const history = db
      .prepare(
        "SELECT i.*,r.total,r.at FROM invites i LEFT JOIN responses r USING(token) ORDER BY created DESC,i.rowid DESC",
      )
      .all()
      .map(({ token, ...r }) => {
        if (r.expires <= Date.now() && r.state === "Pendiente")
          r.state = "Sin respuesta";
        if (!live && r.kind === "Simulación" && r.state === "Pendiente")
          r.url = link(token);
        return r;
      });
    const programs = db
      .prepare(
        "SELECT id,payload,updated,approach,category,source FROM program_templates ORDER BY source DESC,approach,category",
      )
      .all()
      .map((r) => ({
        ...JSON.parse(r.payload),
        id: r.id,
        updated: r.updated,
        approach: r.approach,
        category: r.category,
        source: r.source,
      }));
    const assignments = db
      .prepare(
        "SELECT a.token,a.id,a.programId,a.payload,a.at,r.at AS answeredAt,r.answers,i.state FROM program_assignments a LEFT JOIN program_responses r USING(token) LEFT JOIN invites i USING(token) ORDER BY a.at DESC",
      )
      .all()
      .map((r) => ({
        ...r,
        payload: JSON.parse(r.payload),
        answers: r.answers ? JSON.parse(r.answers) : null,
        ...(!programLive && r.state === "Pendiente" && !r.answeredAt
          ? { url: link(r.token) }
          : {}),
      }));
    return {
      live,
      programLive,
      programSendEnabled,
      plans,
      history,
      programs,
      assignments,
    };
  }
  function saveProgram(data) {
    if (
      !data ||
      typeof data.name !== "string" ||
      !data.name.trim() ||
      data.name.trim().length > 100 ||
      !Array.isArray(data.activities) ||
      !Array.isArray(data.questions) ||
      data.activities.length > 20 ||
      data.questions.length > 30
    )
      return false;
    const approaches = [
      "TCC",
      "Psicoanálisis",
      "ACT",
      "Sistémica",
      "Mindfulness",
      "Integrativo",
      "Personalizado",
    ];
    const clean = {
      name: data.name.trim(),
      description: String(data.description || "")
        .trim()
        .slice(0, 1200),
      approach: approaches.includes(data.approach)
        ? data.approach
        : "Personalizado",
      category:
        String(data.category || "General")
          .trim()
          .slice(0, 80) || "General",
      duration:
        String(data.duration || "A acordar")
          .trim()
          .slice(0, 40) || "A acordar",
      reviewer: String(data.reviewer || "")
        .trim()
        .slice(0, 120),
      activities: data.activities
        .map(String)
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 20),
      questions: data.questions
        .map(String)
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 30),
    };
    if (
      !clean.activities.length ||
      !clean.questions.length ||
      clean.activities.some((x) => x.length > 500) ||
      clean.questions.some((x) => x.length > 300)
    )
      return false;
    const id =
      typeof data.id === "string" &&
      get("SELECT id FROM program_templates WHERE id=?", data.id)
        ? data.id
        : randomBytes(12).toString("hex");
    const prior = get("SELECT source FROM program_templates WHERE id=?", id);
    const source = prior?.source || "custom";
    run(
      "INSERT OR REPLACE INTO program_templates(id,payload,updated,approach,category,source) VALUES(?,?,?,?,?,?)",
      id,
      JSON.stringify(clean),
      Date.now(),
      clean.approach,
      clean.category,
      source,
    );
    return { ...clean, id, source };
  }
  const starterPrograms = [
    {
      id: "base-tcc-registro",
      approach: "TCC",
      category: "Pensamientos y emociones",
      duration: "A acordar",
      name: "Registro de situación, pensamiento y emoción",
      description:
        "Material de apoyo para observar relaciones posibles entre situaciones, interpretaciones y emociones. No busca establecer una explicación única.",
      reviewer: "Material inicial · pendiente de revisión profesional",
      activities: [
        "Elegí una situación concreta de la semana y anotá qué ocurrió, evitando agregar conclusiones.",
        "Registrá el pensamiento que apareció, la emoción y su intensidad de 0 a 10.",
        "Anotá qué evidencia observás a favor y qué otra lectura también podría ser posible.",
        "Traé un ejemplo a la próxima sesión para revisarlo en conjunto.",
      ],
      questions: [
        "¿Qué situación registraste y qué pensamiento apareció?",
        "¿Qué emoción notaste y cómo cambió al considerar otra lectura?",
        "¿Qué te gustaría explorar en sesión?",
      ],
    },
    {
      id: "base-tcc-activacion",
      approach: "TCC",
      category: "Rutina y actividades",
      duration: "A acordar",
      name: "Actividades pequeñas con sentido",
      description:
        "Propuesta de observación y planificación gradual. Ajustar expectativas, accesibilidad y ritmo con el paciente.",
      reviewer: "Material inicial · pendiente de revisión profesional",
      activities: [
        "Elegí una actividad breve que conecte con algo importante para vos.",
        "Definí cuándo y dónde sería más viable hacerla; prepará una alternativa más pequeña.",
        "Antes y después, registrá energía y estado de ánimo de 0 a 10, sin usarlo como evaluación de éxito o fracaso.",
        "Revisá qué facilitó o dificultó realizarla.",
      ],
      questions: [
        "¿Qué actividad intentaste y qué significado tiene para vos?",
        "¿Qué ayudó o puso obstáculos?",
        "¿Qué ajuste realista te gustaría probar?",
        "¿Cómo te sentiste antes y después?",
      ],
    },
    {
      id: "base-psicoanalisis-asociaciones",
      approach: "Psicoanálisis",
      category: "Asociaciones y temas",
      duration: "A acordar",
      name: "Registro de asociaciones y escenas significativas",
      description:
        "Soporte para llevar material subjetivo a sesión. Las asociaciones se exploran con el profesional y no se interpretan automáticamente desde el formulario.",
      reviewer: "Material inicial · pendiente de revisión profesional",
      activities: [
        "Anotá una escena, recuerdo o tema que haya quedado presente durante la semana.",
        "Escribí libremente durante unos minutos lo que te venga a la mente, sin buscar una conclusión.",
        "Si aparece una pausa, una duda o un cambio de tema, podés registrarlo tal como lo notaste.",
        "Elegí qué fragmento te interesa retomar en sesión.",
      ],
      questions: [
        "¿Qué escena o tema elegiste traer?",
        "¿Qué asociaciones o recuerdos aparecieron al escribir?",
        "¿Qué parte te gustaría conversar en sesión?",
      ],
    },
    {
      id: "base-act-valores",
      approach: "ACT",
      category: "Valores y acción comprometida",
      duration: "A acordar",
      name: "Un paso pequeño hacia lo importante",
      description:
        "Invitación a identificar una dirección valiosa y observar qué ocurre al acercarse a ella, incluso cuando aparecen experiencias difíciles.",
      reviewer: "Material inicial · pendiente de revisión profesional",
      activities: [
        "Elegí un área de vida importante para vos y describí qué valor querés expresar allí.",
        "Definí una acción pequeña y concreta para esta semana.",
        "Cuando aparezca una barrera interna, nombrá brevemente lo que notás y decidí si querés continuar, ajustar o pausar.",
        "Registrá lo que aprendiste, sin calificarlo como éxito o fracaso.",
      ],
      questions: [
        "¿Qué valor o área elegiste?",
        "¿Qué paso intentaste y qué barreras notaste?",
        "¿Qué aprendiste sobre lo que te importa?",
      ],
    },
    {
      id: "base-sistemica-patrones",
      approach: "Sistémica",
      category: "Relaciones y contexto",
      duration: "A acordar",
      name: "Observar secuencias en contexto",
      description:
        "Guía para describir interacciones y contexto sin asignar culpas ni asumir causalidad. Adaptar al encuadre individual, familiar o de pareja.",
      reviewer: "Material inicial · pendiente de revisión profesional",
      activities: [
        "Elegí una interacción concreta y describí qué pasó antes, durante y después.",
        "Anotá qué hizo cada persona observablemente, evitando atribuir intenciones.",
        "Buscá una ocasión en que la secuencia haya sido distinta, aunque sea un poco.",
        "Traé a sesión una pregunta sobre el patrón que observaste.",
      ],
      questions: [
        "¿Qué secuencia observaste y en qué contexto?",
        "¿Qué respuesta distinta apareció alguna vez?",
        "¿Qué pregunta te surge sobre esta interacción?",
      ],
    },
    {
      id: "base-mindfulness-observacion",
      approach: "Mindfulness",
      category: "Atención y experiencia presente",
      duration: "A acordar",
      name: "Pausa breve de observación",
      description:
        "Ejercicio optativo de atención a la experiencia presente. Se puede omitir o adaptar si genera malestar.",
      reviewer: "Material inicial · pendiente de revisión profesional",
      activities: [
        "Elegí un momento tranquilo y una duración breve que te resulte cómoda.",
        "Orientá la atención a un ancla sencilla, como sonidos del entorno o el contacto de los pies con el suelo.",
        "Cuando notes que la atención se fue, reconocelo con amabilidad y volvé al ancla si querés.",
        "Podés detenerte en cualquier momento y describir qué necesitás.",
      ],
      questions: [
        "¿Qué ancla elegiste y cuánto tiempo te resultó cómodo?",
        "¿Qué notaste al volver la atención?",
        "¿Qué adaptarías o preferís conversar antes de repetir?",
      ],
    },
  ];
  for (const program of starterPrograms) {
    if (get("SELECT id FROM program_templates WHERE id=?", program.id))
      continue;
    const { id, ...payload } = program;
    run(
      "INSERT INTO program_templates(id,payload,updated,approach,category,source) VALUES(?,?,?,?,?,?)",
      id,
      JSON.stringify(payload),
      Date.now(),
      program.approach,
      program.category,
      "library",
    );
  }
  if (seedDemo) {
    const examples = [
      ["base-tcc-registro", 2],
      ["base-act-valores", 1],
      ["base-sistemica-patrones", 0],
    ];
    const fixtures = require("../demo/fixtures.cjs").cases;
    for (let i = 0; i < examples.length && i < fixtures.length; i++) {
      const [programId, daysAgo] = examples[i];
      const patientId = fixtures[i].id;
      if (
        get(
          "SELECT token FROM program_assignments WHERE id=? AND programId=?",
          patientId,
          programId,
        )
      )
        continue;
      const template = get(
        "SELECT payload FROM program_templates WHERE id=?",
        programId,
      );
      if (!template) continue;
      const at = Date.now() - daysAgo * day;
      const token = randomBytes(24).toString("base64url");
      run(
        "INSERT INTO invites VALUES(?,?,?,?,?,?,?,NULL)",
        token,
        patientId,
        "Programa",
        at,
        at + 3 * day,
        "Pendiente",
        null,
      );
      run(
        "INSERT INTO program_assignments VALUES(?,?,?,?,?)",
        token,
        patientId,
        programId,
        template.payload,
        at,
      );
    }
  }
  async function assignProgram({
    id,
    programId,
    email: recipient,
    contactConsent,
  }) {
    if (programLive && contactConsent !== true) return false;
    const patient = contacts
      .prepare("SELECT id FROM identity WHERE id=?")
      .get(id);
    const template = get(
      "SELECT payload FROM program_templates WHERE id=?",
      programId,
    );
    const email =
      typeof recipient === "string" ? recipient.trim() : contact(id);
    if (
      !patient ||
      !template ||
      !validEmail(email) ||
      get("SELECT 1 FROM archived WHERE id=?", id)
    )
      return false;
    const token = issue(id, "Programa", Date.now());
    if (programLive)
      run(
        "UPDATE invites SET contactConsentAt=? WHERE token=?",
        Date.now(),
        token,
      );
    run(
      "INSERT INTO program_assignments VALUES(?,?,?,?,?)",
      token,
      id,
      programId,
      template.payload,
      Date.now(),
    );
    let state = "Pendiente";
    let reason;
    if (programSendEnabled && !programLive) {
      state = "Error de envío";
      reason =
        "Falta completar PULSO_SEND=yes, RESEND_API_KEY, SMTP_FROM y PULSO_URL HTTPS.";
    } else if (programLive) {
      const { sendRegistration } = await import("../mail/resend.mjs");
      const delivery = await sendRegistration(
        {
          recipient: email,
          again: false,
          program: true,
          url: env.PULSO_URL + "/patient.html#" + token,
          expires: Date.now() + 3 * day,
          key: token,
        },
        fetch,
        env,
      );
      state = delivery.state;
      reason = delivery.reason;
    }
    run("UPDATE invites SET state=? WHERE token=?", state, token);
    return { ok: true, state: lookup(token).state, reason };
  }
  function programFor(token) {
    const row = get(
      "SELECT payload FROM program_assignments WHERE token=?",
      token,
    );
    return (
      row && {
        program: JSON.parse(row.payload),
        answered: !!get(
          "SELECT token FROM program_responses WHERE token=?",
          token,
        ),
      }
    );
  }
  function submitProgram(token, answers, at = Date.now()) {
    const row = lookup(token),
      program = programFor(token);
    if (
      !row ||
      row.expires <= at ||
      row.state === "Respondido" ||
      !program ||
      !Array.isArray(answers) ||
      answers.length !== program.program.questions.length ||
      answers.some((x) => typeof x !== "string" || !x.trim() || x.length > 2000)
    )
      return false;
    run(
      "INSERT INTO program_responses VALUES(?,?,?)",
      token,
      at,
      JSON.stringify(answers),
    );
    run("UPDATE invites SET state='Respondido' WHERE token=?", token);
    return true;
  }
  return {
    agenda: require("./agenda.cjs")(db, run, get, seedDemo),
    ...require("./profiles.cjs")(db, contacts, run, get, contact),
    lookup,
    submit,
    results,
    plan,
    issue,
    tick,
    snapshot,
    saveProgram,
    assignProgram,
    programFor,
    submitProgram,
    contact,
    close() {
      db.close();
      contacts.close();
    },
  };
}
module.exports = createStore;
