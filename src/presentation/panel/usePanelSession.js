import { useEffect, useState, useRef } from "react";
export const draftMessages = {
  saved: "Borrador guardado",
  pending: "Guardando borrador…",
  failed: "Sin guardar. Revisá la conexión y volvé a editar.",
};
export function usePanelSession(demo, cases) {
  const [expires, setExpires] = useState(0);
  const [ending, setEnding] = useState(false);
  const expired = useRef(false);
  const dirty = cases.some((c) =>
    Object.values(c.draftStatus ?? {}).some(
      (s) => s && s !== draftMessages.saved,
    ),
  );
  useEffect(() => {
    if (demo) return;
    function session(event) {
      setExpires(event.detail);
    }
    function expire() {
      expired.current = true;
    }
    function protect(event) {
      if (
        !expired.current &&
        (dirty || document.querySelector('dialog input[name="name"]')?.value)
      ) {
        event.preventDefault();
        event.returnValue = true;
      }
    }
    window.addEventListener("pulso-session", session);
    window.addEventListener("pulso-expired", expire);
    window.addEventListener("beforeunload", protect);
    return () => {
      window.removeEventListener("pulso-session", session);
      window.removeEventListener("pulso-expired", expire);
      window.removeEventListener("beforeunload", protect);
    };
  }, [demo, dirty]);
  useEffect(() => {
    if (!expires) return;
    setEnding(false);
    const remaining = expires - Date.now();
    const warning = setTimeout(
      () => setEnding(true),
      Math.max(0, remaining - 300000),
    );
    const lock = setTimeout(
      () => {
        expired.current = true;
        window.location.replace("/login");
      },
      Math.max(0, remaining),
    );
    return () => {
      clearTimeout(warning);
      clearTimeout(lock);
    };
  }, [expires]);
  useEffect(() => {
    if (demo) return;
    function restore(event) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [demo]);
  return { ending, expires };
}
