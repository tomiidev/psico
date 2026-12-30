"use client";
import { useState } from "react";

export function PasswordRecovery({ reset = false }) {
  const [message, setMessage] = useState("");
  async function submit(event) {
    event.preventDefault(); setMessage("");
    const form = new FormData(event.currentTarget);
    const body = reset
      ? { token: new URLSearchParams(location.search).get("token"), newPassword: form.get("newPassword") }
      : { username: form.get("username"), email: form.get("email") };
    try {
      const response = await fetch("/" + (reset ? "reset-password" : "reset-request"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) throw Error();
      setMessage(reset ? "Contraseña actualizada. Ya podés iniciar sesión." : "Si los datos coinciden con una cuenta, recibirás un enlace para restablecer la contraseña.");
    } catch { setMessage("No se pudo completar la solicitud. Revisá los datos e intentá de nuevo."); }
  }
  return <main className="recovery"><form onSubmit={submit}>
    <h1>{reset ? "Elegir contraseña nueva" : "Recuperar contraseña"}</h1>
    {reset ? <label>Contraseña nueva<input name="newPassword" type="password" minLength={12} maxLength={512} autoComplete="new-password" required /></label> : <><label>Usuario<input name="username" autoComplete="username" required /></label><label>Correo del perfil profesional<input name="email" type="email" autoComplete="email" required /></label></>}
    <button>{reset ? "Guardar contraseña" : "Enviar enlace"}</button>
    {message && <p role="status">{message}</p>}
    <a href="/login">Volver al inicio de sesión</a>
  </form></main>;
}
