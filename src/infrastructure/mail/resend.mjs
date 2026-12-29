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
  { recipient, again, url, expires, key },
  send = fetch,
) {
  let state = "Verificar envío";
  let reason;
  try {
    const res = await send("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Idempotency-Key": key,
      },
      body: JSON.stringify({
        from: process.env.SMTP_FROM,
        to: [recipient],
        subject: again
          ? "Recordatorio de tu registro"
          : "Tu registro está disponible",
        text:
          "Podés completar tu registro desde este enlace personal de un solo uso. No lo compartas.\n\n" +
          url +
          "\n\nDisponible hasta " +
          new Date(expires).toLocaleString("es-UY", {
            timeZone: "America/Montevideo",
          }) +
          " (Uruguay). Si no esperabas este mensaje, ignoralo.",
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
