function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function emailContent({ url, expires, program = false, again = false }) {
  const title = program
    ? "Tenés actividades para revisar"
    : again
      ? "Te invitamos a completar tu encuesta"
      : "Tu encuesta está disponible";
  const intro = program
    ? "Tu profesional preparó un programa para vos. Abrí el enlace para revisar las actividades y responder cuando estés listo."
    : "Tu profesional te invita a completar una encuesta breve de seguimiento. Podés responder desde el celular o la computadora.";
  const button = program ? "Abrir mi programa" : "Completar encuesta";
  const safeUrl = escapeHtml(url);
  const date = new Date(expires).toLocaleString("es-UY", {
    timeZone: "America/Montevideo",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const text = `Hola,\n\n${intro}\n\n${button}: ${url}\n\nEste enlace personal es de un solo uso y está disponible hasta ${date} (Uruguay). No lo compartas. Si no esperabas este mensaje, podés ignorarlo. No respondas con datos personales.`;
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f7f6;font-family:Arial,Helvetica,sans-serif;color:#203a3b">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(intro)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f7f6;padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #dce9e5;border-radius:18px;overflow:hidden">
        <tr><td style="padding:24px 32px;background:#08776e">
          <table role="presentation" cellspacing="0" cellpadding="0"><tr>
            <td width="38" height="38" align="center" valign="middle" style="width:38px;height:38px;border-radius:11px;background:#ffffff;color:#08776e;font-size:22px;font-weight:700">
              P
            </td><td style="padding-left:11px;color:#fff;font-size:21px;font-weight:700;letter-spacing:.2px">Pulso</td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:34px 32px 14px">
          <div style="display:inline-block;padding:6px 10px;border-radius:999px;background:#eaf5f2;color:#12685f;font-size:12px;font-weight:700;letter-spacing:.3px">${program ? "PROGRAMA" : "SEGUIMIENTO"}</div>
          <h1 style="margin:18px 0 12px;color:#173b3a;font-size:26px;line-height:1.25">${title}</h1>
          <p style="margin:0;color:#526765;font-size:16px;line-height:1.65">${escapeHtml(intro)}</p>
          <div style="padding:28px 0 22px;text-align:center">
            <a href="${safeUrl}" style="display:inline-block;padding:14px 24px;border-radius:10px;background:#08776e;color:#fff;text-decoration:none;font-size:15px;font-weight:700">${button}</a>
          </div>
          <p style="margin:0;color:#72817e;font-size:13px;line-height:1.6">El enlace es personal, de un solo uso y vence el <strong style="color:#435653">${escapeHtml(date)} (hora de Uruguay)</strong>.</p>
        </td></tr>
        <tr><td style="padding:20px 32px 26px;border-top:1px solid #edf1ef">
          <p style="margin:0 0 8px;color:#526765;font-size:13px;line-height:1.55">Si el botón no abre, copiá este enlace en tu navegador:</p>
          <p style="margin:0;overflow-wrap:anywhere;font-size:12px;line-height:1.6"><a href="${safeUrl}" style="color:#08776e">${safeUrl}</a></p>
          <p style="margin:18px 0 0;color:#87928f;font-size:12px;line-height:1.55">Si no esperabas este mensaje, podés ignorarlo. Por tu privacidad, no respondas a este correo con datos personales.</p>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;color:#87928f;font-size:11px">Pulso · Seguimiento profesional</p>
    </td></tr>
  </table>
</body></html>`;
  return {
    subject: program
      ? "Tenés actividades de seguimiento disponibles"
      : again
        ? "Recordatorio: tu encuesta está disponible"
        : "Tu encuesta está disponible",
    text,
    html,
  };
}

module.exports = { emailContent };
