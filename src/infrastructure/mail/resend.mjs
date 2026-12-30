import { createRequire } from "node:module";
const { emailContent } = createRequire(import.meta.url)("./templates.cjs");

function rejection(status, message) {
  if (status === 429)
    return "Revisá la cuota y el límite de solicitudes de Resend.";
  if (status === 401 || /api key/i.test(message))
    return "Revisá RESEND_API_KEY y sus permisos de envío.";
  if (/testing emails|your own email/i.test(message))
    return "El remitente de prueba solo permite enviar a la dirección de la cuenta de Resend.";
  if (/domain|from|sender/i.test(message))
    return "Revisá SMTP_FROM y la verificación del dominio en Resend.";
  return "Consultá el último POST /emails en los registros de Resend.";
}
export async function sendRegistration(
  { recipient, again, url, expires, key, program = false },
  send = fetch,
  env = process.env,
) {
  let state = "Verificar envío";
  let reason;
  const content = emailContent({ url, expires, program, again });
  try {
    const res = await send("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Idempotency-Key": key,
      },
      body: JSON.stringify({
        from: env.SMTP_FROM,
        to: [recipient],
        subject: content.subject,
        text: content.text,
        html: content.html,
      }),
    });
    if (res.ok) state = again ? "Enviado" : "Pendiente";
    else if (res.status < 500) {
      state = "Error de envío";
      const body = await res.json().catch(() => null);
      reason = `Resend (${res.status}). ${rejection(res.status, body?.message)}`;
    }
  } catch {
    /* No reenviar ante una entrega incierta. */
  }
  return { state, reason };
}

export async function sendPasswordReset({ recipient, url, key }, send = fetch, env = process.env) {
  if (env.PULSO_SEND !== "yes" || !env.RESEND_API_KEY || !env.SMTP_FROM) return false;
  try {
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.RESEND_API_KEY, "Idempotency-Key": key },
      body: JSON.stringify({
        from: env.SMTP_FROM,
        to: [recipient],
        subject: "Recuperá el acceso a Pulso",
        text: `Recibimos una solicitud para cambiar la contraseña de Pulso. Usá este enlace dentro de 30 minutos: ${url}\n\nSi no hiciste esta solicitud, ignorá este correo.`,
        html: `<p>Recibimos una solicitud para cambiar la contraseña de Pulso.</p><p><a href="${url}">Elegir una contraseña nueva</a></p><p>El enlace vence en 30 minutos. Si no hiciste esta solicitud, ignorá este correo.</p>`,
      }),
    });
    return response.ok;
  } catch { return false; }
}
