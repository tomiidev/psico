const mail = require("nodemailer");
module.exports = function transportFor(base, env) {
  const live = Boolean(
    env.SMTP_HOST &&
    env.SMTP_USER &&
    env.SMTP_PASS &&
    env.SMTP_FROM &&
    /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(env.PULSO_URL || "") &&
    env.PULSO_SEND === "yes",
  );
  const origin = live ? env.PULSO_URL : base;
  const port = Number(env.SMTP_PORT || 465);
  const transport = mail.createTransport(
    live
      ? {
          host: env.SMTP_HOST,
          port,
          secure: port === 465,
          requireTLS: true,
          auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
          connectionTimeout: 10000,
          socketTimeout: 30000,
        }
      : { jsonTransport: true },
  );
  const link = (key) => origin + "/patient.html#" + key;

  async function send(item, key, again, email) {
    await transport.sendMail({
      from: live ? env.SMTP_FROM : "demo@example.invalid",
      to: email,
      subject: again
        ? "Recordatorio de tu registro"
        : "Tu registro está disponible",
      text:
        "Hola,\n\nPodés completar tu registro desde este enlace personal de un solo uso. No lo compartas.\n\n" +
        link(key) +
        "\n\nDisponible hasta " +
        new Date(item.expires).toLocaleString("es-UY", {
          timeZone: "America/Montevideo",
        }) +
        " (Uruguay). Si no esperabas este mensaje, ignoralo. No respondas con datos personales.",
    });
  }
  return { send, link, live };
};
