import { createContext, useContext, useEffect, useRef } from "react";
import { initials } from "../../domain/patient.mjs";
export const Context = createContext(null);
export const usePanel = () => useContext(Context);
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
