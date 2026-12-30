import { useEffect } from "react";
import { mergeResults } from "../../application/consultation.mjs";
export function usePanelPolling({
  ready,
  mode,
  tab,
  api,
  refresh,
  demo,
  followup,
  cloud,
  patients,
  setCalendar,
  status,
  setTracking,
  offline,
}) {
  useEffect(() => {
    if (ready !== "ready") return;
    const wantsResults = followup && mode === "review";
    const wantsCalendar = mode === "calendar";
    const wantsTracking =
      followup &&
      (mode === "tracking" ||
        mode === "programs" ||
        (mode === "sheet" && (tab === 3 || (demo && tab === 8))));
    if (!wantsResults && !wantsCalendar && !wantsTracking) return;
    const repeats = wantsResults || wantsCalendar;
    let active = true,
      timeout;
    async function poll() {
      try {
        if (wantsResults) {
          const results = await api.results();
          if (!active) return;
          patients((list) => mergeResults(list, results));
        }
        if (wantsCalendar) {
          const next = await api.agenda();
          if (active)
            setCalendar((prev) => (next.version >= prev.version ? next : prev));
        }
        if (active) status("Conectado · Actualización automática");
      } catch {
        if (active) status("Sin conexión · Reintentando…");
      }
      if (active && wantsTracking) {
        try {
          const data = await api.tracking();
          if (active) {
            setTracking(data);
            offline(false);
          }
        } catch {
          if (active) offline(true);
        }
      }
      if (active && repeats) timeout = setTimeout(poll, cloud ? 15000 : 1500);
    }
    timeout = setTimeout(poll, repeats ? (cloud ? 15000 : 1500) : 0);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [
    ready,
    mode,
    tab,
    api,
    refresh,
    demo,
    followup,
    cloud,
    patients,
    setCalendar,
    status,
    setTracking,
    offline,
  ]);
}
