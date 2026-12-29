import { useEffect, useRef, useState } from "react";
import { pending } from "../../domain/clinical.mjs";
const icons = {
  patients:
    "M15 21v-2a6 6 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 4a4 4 0 0 1 0 7 M18 14q4 1 4 7",
  calendar: "M4 5h16v16H4z M8 3v4m8-4v4M4 10h16",
  review: "M4 4h16v16H4z M8 12l3 3 5-6",
  tracking: "M2 12h5l3-8 4 16 3-8h5",
  programs: "M4 4h16v16H4z M8 8h8M8 12h8M8 16h5",
};
function Icon({ path }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}
export function Header({ demo, programsAvailable = false, followup, cases, mode, switchMode }) {
  const drawer = useRef(null);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1000px)");
    const sync = () => setMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const active = mode === "sheet" ? "patients" : mode;
  const brand = (
    <strong>
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <rect width="34" height="34" fill="#08776e" />
        <path
          d="M5 18h6l4-10 4 18 4-12 2 4h4"
          stroke="white"
          fill="none"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </svg>
      Pulso
    </strong>
  );
  const menu = (
    <nav id="menu" aria-label="Principal">
      {[
        ["patients", "Pacientes"],
        ["calendar", "Agenda"],
        ...(followup
          ? [
              [
                "review",
                "Por revisar · " +
                  cases.filter((c) => !c.archived && pending(c)).length,
              ],
              ["tracking", "Seguimientos"],
              ...(demo || programsAvailable ? [["programs", "Programas"]] : []),
            ]
          : []),
      ].map(([key, label]) => (
        <button
          key={key}
          onClick={() => {
            drawer.current?.close();
            switchMode(key);
          }}
          className={active === key ? "chosen" : ""}
          aria-current={active === key ? "page" : undefined}
        >
          {mobile && <Icon path={icons[key]} />}
          {label}
        </button>
      ))}
    </nav>
  );
  const logout = (
    <form method="post" action="/logout">
      <button type="submit">
        {mobile && <Icon path="M10 4H4v16h6 M9 12h12m-5-5 5 5-5 5" />}Cerrar
        sesión
      </button>
    </form>
  );
  return (
    <header className="panelHeader">
      {mobile && (
        <button
          className="menuToggle"
          aria-label="Abrir menú"
          aria-haspopup="dialog"
          onClick={() => drawer.current.showModal()}
        >
          <Icon path="M3 6h18M3 12h18M3 18h12" />
        </button>
      )}
      {brand}
      {!mobile && menu}
      <small>
        {demo ? "Demo · Datos ficticios" : "Pruebas · Solo datos ficticios"}
      </small>
      {demo && <b className="avatar">ML</b>}
      {mobile ? (
        <dialog
          ref={drawer}
          className="panelDrawer"
          aria-label="Menú principal"
          onClick={(e) => {
            if (e.target === e.currentTarget) drawer.current.close();
          }}
        >
          <div className="drawerContent">
            <div className="drawerTitle">
              {brand}
              <button
                className="menuToggle"
                aria-label="Cerrar menú"
                onClick={() => drawer.current.close()}
              >
                <Icon path="M6 6l12 12M6 18 18 6" />
              </button>
            </div>
            {menu}
            {logout}
          </div>
        </dialog>
      ) : (
        logout
      )}
    </header>
  );
}
