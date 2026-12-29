import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { initials } from "../../domain/patient.mjs";
export const Context = createContext(null);
const TrackingContext = createContext(null);
export const usePanel = () => useContext(Context);
export const usePanelTracking = () => useContext(TrackingContext);
export function TrackingProvider({ children }) {
  const [tracking, setTracking] = useState({ plans: [], history: [] });
  const [trackingError, setTrackingError] = useState(false);
  const updateTracking = useCallback((next) => {
    setTracking((current) =>
      JSON.stringify(current) === JSON.stringify(next) ? current : next,
    );
  }, []);
  return (
    <TrackingContext.Provider
      value={{
        tracking,
        trackingError,
        setTracking: updateTracking,
        setTrackingError,
      }}
    >
      {children}
    </TrackingContext.Provider>
  );
}
export function Modal({ children, busy, labelledBy, describedBy }) {
  const ref = useRef(null),
    { close } = usePanel();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector("#body, input[name=name]")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        if (busy) event.preventDefault();
        else close();
      }}
    >
      <article id="editor">{children}</article>
    </dialog>
  );
}
export function Title({ children }) {
  const { close } = usePanel();
  return (
    <div className="row">
      <h2>{children}</h2>
      <button type="button" onClick={close}>
        Cerrar
      </button>
    </div>
  );
}
export function Portrait({ c }) {
  const { cases } = usePanel();
  return (
    <span className={"portrait shade" + cases.indexOf(c)}>
      {initials(c.name)}
    </span>
  );
}
