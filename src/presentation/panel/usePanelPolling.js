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
    let active = true,
      timeout;
    async function poll() {
      try {
        if (followup) {
          const results = await api.results();
          if (!active) return;
          patients((list) => mergeResults(list, results));
        }
        if (!demo || mode === "calendar" || mode === "patients" || tab === 0) {
          const next = await api.agenda();
          if (active)
            setCalendar((prev) => (next.version >= prev.version ? next : prev));
        }
        if (active) status("Conectado · Actualización automática");
      } catch {
        if (active) status("Sin conexión · Reintentando…");
      }
      if (
        active &&
        followup &&
        (mode === "tracking" ||
          mode === "programs" ||
          (mode === "sheet" && tab >= 3))
      ) {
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
      if (active) timeout = setTimeout(poll, cloud ? 15000 : 1500);
    }
    poll();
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
