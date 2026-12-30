"use client";
import { useState } from "react";
import "./panel.css";

export function PasswordRecovery({ reset = false }) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    setMessage("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    const body = reset
      ? { token: new URLSearchParams(location.search).get("token"), newPassword: form.get("newPassword") }
      : { username: form.get("username"), email: form.get("email") };
    try {
      const response = await fetch("/" + (reset ? "reset-password" : "reset-request"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) throw Error();
      setMessage(reset ? "Contraseña actualizada. Ya podés iniciar sesión." : "Si los datos coinciden con una cuenta, recibirás un enlace para restablecer la contraseña.");
    } catch { setMessage("No se pudo completar la solicitud. Revisá los datos e intentá de nuevo."); }
    finally { setPending(false); }
  }
  const success = reset && message.startsWith("Contraseña actualizada");
  return <main className="recovery">
    <a className="recoveryBrand" href="/login" aria-label="Pulso, volver al inicio de sesión">
      <span className="recoveryBrandMark" aria-hidden="true">p</span>
      <span>Pulso<small>Espacio profesional</small></span>
    </a>
    <section className="recoveryCard" aria-labelledby="recoveryTitle">
      <div className="recoveryIcon" aria-hidden="true">
        {reset ? <svg viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3M6 10h12v11H6z"/><path d="M12 14v3"/></svg> : <svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 8.5 12M12 7v5l3 2"/><path d="M16 3h5v5"/></svg>}
      </div>
      <p className="recoveryEyebrow">ACCESO PROFESIONAL</p>
      <h1 id="recoveryTitle">{reset ? "Elegí una contraseña nueva" : "Recuperá tu acceso"}</h1>
      <p className="recoveryIntro">{reset ? "Creá una contraseña segura para volver a tu espacio de trabajo." : "Te vamos a enviar un enlace para cambiar tu contraseña de forma segura."}</p>
      <form onSubmit={submit}>
        {reset ? <label>Contraseña nueva
          <input name="newPassword" type="password" minLength={12} maxLength={512} autoComplete="new-password" required aria-describedby="passwordHint" />
          <small id="passwordHint" className="recoveryHint">Usá al menos 12 caracteres.</small>
        </label> : <>
          <label>Usuario<input name="username" autoComplete="username" required /></label>
          <label>Correo del perfil profesional<input name="email" type="email" autoComplete="email" required /></label>
        </>}
        <button className="recoverySubmit" disabled={pending}>{pending ? "Procesando…" : reset ? "Guardar contraseña" : "Enviar enlace"}<span aria-hidden="true">→</span></button>
        {message && <p className={`recoveryMessage${success ? " isSuccess" : ""}`} role="status">{message}</p>}
      </form>
      <a className="recoveryBack" href="/login"><span aria-hidden="true">←</span> Volver al inicio de sesión</a>
    </section>
    <p className="recoveryFoot">Pulso <span aria-hidden="true">·</span> Tu espacio de trabajo, con calma.</p>
  </main>;
}
