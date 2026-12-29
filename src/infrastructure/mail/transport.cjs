const mail = require("nodemailer");
const { emailContent } = require("./templates.cjs");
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
    const content = emailContent({
      url: link(key),
      expires: item.expires,
      again,
    });
    await transport.sendMail({
      from: live ? env.SMTP_FROM : "demo@example.invalid",
      to: email,
      subject: content.subject,
      text: content.text,
      html: content.html,
    });
  }
  return { send, link, live };
};
