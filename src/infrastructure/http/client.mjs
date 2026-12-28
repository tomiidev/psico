export async function request(path, data) {
  const response = await fetch(
    "/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(30000),
        }
      : { signal: AbortSignal.timeout(4500) },
  );
  const expires = Number(response.headers.get("X-Session-Expires"));
  if (expires)
    window.dispatchEvent(new CustomEvent("pulso-session", { detail: expires }));
  if (response.status === 401) {
    window.dispatchEvent(new Event("pulso-expired"));
    window.location.replace("/login");
  }
  if (!response.ok)
    throw Object.assign(new Error("No se pudo completar la operación"), {
      status: response.status,
    });
  return response.json();
}
