import { useEffect, useState } from "react";

async function call(path, body) {
  const response = await fetch("/" + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (!response.ok) throw Error(String(response.status));
  return response.json();
}

export function ProfessionalProfile({ demo = false }) {
  const [profile, setProfile] = useState({ name: "", email: "", username: "" });
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNext] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (demo) {
      try { setProfile(JSON.parse(localStorage.getItem("pulso_demo_professional") || "null") || { name: "Profesional de demostración", email: "profesional@example.invalid", username: "demo" }); }
      catch { setProfile({ name: "Profesional de demostración", email: "profesional@example.invalid", username: "demo" }); }
      return;
    }
    call("professional").then(setProfile).catch(() => setMessage("No se pudo cargar el perfil."));
  }, [demo]);
  async function save(event) {
    event.preventDefault(); setMessage("");
    try {
      if (demo) {
        const saved = { ...profile, name: profile.name.trim(), email: profile.email.trim().toLowerCase() };
        localStorage.setItem("pulso_demo_professional", JSON.stringify(saved));
        setProfile(saved);
      } else setProfile(await call("professional", { action: "save", name: profile.name, email: profile.email }));
      setMessage("Perfil actualizado.");
    }
    catch { setMessage("Revisá el nombre y el correo."); }
  }
  async function password(event) {
    event.preventDefault(); setMessage("");
    try { await call("professional", { action: "password", currentPassword, newPassword }); setMessage("Contraseña actualizada. Iniciá sesión de nuevo."); setTimeout(() => location.assign("/login"), 1200); }
    catch (error) { setMessage(error.message === "401" ? "La contraseña actual no coincide." : "Usá al menos 12 caracteres para la contraseña nueva."); }
  }
  return <section className="professionalProfile">
    <h1>Perfil profesional</h1>
    <form onSubmit={save}>
      <label>Usuario<input value={profile.username} readOnly /></label>
      <label>Nombre profesional<input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} maxLength={90} required /></label>
      <label>Correo para recuperar la cuenta<input type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} maxLength={254} required /></label>
      <button>Guardar perfil</button>
    </form>
    {!demo && <><h2>Cambiar contraseña</h2>
    <form onSubmit={password}>
      <label>Contraseña actual<input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} required /></label>
      <label>Contraseña nueva<input type="password" autoComplete="new-password" minLength={12} value={newPassword} onChange={(e) => setNext(e.target.value)} required /></label>
      <button>Actualizar contraseña</button>
    </form></>}
    {demo && <p>La demo no tiene una cuenta ni contraseña. El cambio y la recuperación por correo están disponibles en producción local.</p>}
    {message && <p role="status">{message}</p>}
  </section>;
}
