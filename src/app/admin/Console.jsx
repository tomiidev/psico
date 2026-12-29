"use client";
import { useState, useEffect, useRef } from "react";
import styles from "./admin.module.css";
const states = {
  active: "Activa",
  trial: "En prueba",
  suspended: "Suspendida",
};
const tabs = ["Consultorios", "Profesionales", "Planes", "Suscripciones"];
const actions = ["Nuevo consultorio", "Agregar profesional", "Nuevo plan"];
const money = (n) =>
  new Intl.NumberFormat("es-UY", {
    style: "currency",
    currency: "UYU",
    maximumFractionDigits: 0,
  }).format(n);
const date = (s) => (s ? s.split("-").reverse().join("/") : "Sin fecha");
const paths = [
  "M4 21V3h12v18M16 9h5v12H2M8 7h4M8 11h4M8 21v-6h4v6",
  "M16 21v-2a6 6 0 0 0-6-6H8a6 6 0 0 0-6 6v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q5 3 0 6M18 14q4 1 4 6",
  "M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4",
  "M4 5h16v16H4zM8 3v4M16 3v4M4 10h16M9 15l2 2 4-4",
  "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
];
function Icon({ i }) {
  return (
    <svg
      aria-hidden="true"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <path d={paths[i]} />
    </svg>
  );
}
function Brand() {
  return (
    <div className={styles.brand}>
      <svg width="32" height="32" viewBox="0 0 34 34">
        <rect width="34" height="34" fill="#08776e" rx="8" />
        <path
          d="M5 18h6l4-10 4 18 4-12 2 4h4"
          stroke="white"
          fill="none"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </svg>
      Pulso
    </div>
  );
}
function Badge({ status, children }) {
  return (
    <span className={styles.badge} data-status={status}>
      {children || states[status]}
    </span>
  );
}
async function api(body) {
  const res = await fetch(
    "/admin/api",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const result = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(result.error || "Volvé a iniciar sesión."), {
      status: res.status,
    });
  return result;
}
function Modal({ children, close }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-labelledby="title"
    >
      {children}
    </dialog>
  );
}
export default function Console() {
  const [data, setData] = useState(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState(0),
    [q, search] = useState(""),
    [filter, setFilter] = useState(""),
    [modal, setModal] = useState(null),
    [notice, setNotice] = useState("");
  const open = (value) => {
    setError("");
    setNotice("");
    setModal(value);
  };
  const navigate = (i) => {
    setTab(i);
    search("");
    setFilter("");
    open(null);
  };
  const logout = () => {
    setData(null);
    navigate(0);
  };
  useEffect(() => {
    api()
      .then(setData)
      .catch((e) => {
        setData(null);
        if (e.status !== 401) setError(e.message);
      });
  }, []);
  useEffect(() => {
    if (!data) return;
    const timer = setInterval(
      () =>
        api()
          .then(setData)
          .catch((e) => {
            if (e.status === 401) logout();
          }),
      60000,
    );
    return () => clearInterval(timer);
  }, [data]);
  async function save(body) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api(body);
      if (body.action === "logout") {
        logout();
        return;
      }
      if (result.password) open({ action: "password", ...result });
      else {
        open(null);
        if (body.action !== "login") setNotice("Cambios guardados.");
      }
      setData(await api());
    } catch (e) {
      if (e.status === 401) logout();
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if ("price" in values) values.price = Number(values.price);
    save({ ...modal, ...values, action: modal?.action || "login" });
  }
  const warning = error && <p role="alert">{error}</p>;
  if (!data)
    return (
      <main className={styles.admin}>
        <div className={styles.login}>
          <form onSubmit={submit}>
            <Brand />
            <h1>Administración</h1>
            {data === undefined ? (
              <p>Verificando acceso…</p>
            ) : (
              <>
                <label>
                  Usuario
                  <input name="username" required autoComplete="username" />
                </label>
                <label>
                  Contraseña
                  <input
                    name="password"
                    type="password"
                    required
                    autoComplete="current-password"
                  />
                </label>
                {warning}
                <button disabled={busy}>Iniciar sesión</button>
                <a href="/login">Acceso para profesionales</a>
              </>
            )}
          </form>
        </div>
      </main>
    );
  const { tenants, members, plans } = data;
  const tenant = (id) => tenants.find((t) => t._id === id);
  const plan = (t) => plans.find((p) => p._id === t.planId);
  const team = (t) => members.filter((m) => m.tenantId === t._id);
  const metrics = [
    tenants.length,
    members.filter(
      (m) => m.active && tenant(m.tenantId)?.status !== "suspended",
    ).length,
    plans.length,
    tenants.filter((t) => t.status === "active").length,
  ];
  const list = [tenants, members, plans, tenants][tab].filter((r) => {
    const text =
      tab === 1
        ? [r._id, tenant(r.tenantId)?.name]
        : tab === 2
          ? [r.name]
          : [r.name, plan(r)?.name, ...team(r).map((m) => m._id)];
    return (
      (!filter || (tab === 1 ? r.tenantId : r.status) === filter) &&
      text.join(" ").toLowerCase().includes(q.trim().toLowerCase())
    );
  });
  const { action } = modal || {};
  const record = tenant(modal?.tenantId);
  const current = plans.find((p) => p._id === modal?.id);
  const edit = (t) => open({ action: "subscription", tenantId: t._id });
  const add = (id) => open({ action: "add", tenantId: id });
  const titles = {
    create: actions[0],
    add: actions[1],
    plan: current ? "Editar plan" : actions[2],
    subscription: "Editar suscripción",
    toggle: modal?.active ? "Activar profesional" : "Desactivar profesional",
    password: "Cuenta creada",
  };
  return (
    <div className={styles.admin}>
      <div className={styles.bar}>
        <div>
          <Brand />
          <span>Administración</span>
          <button
            className={styles.exit}
            disabled={busy}
            onClick={() => save({ action: "logout" })}
          >
            Cerrar sesión
          </button>
        </div>
      </div>
      <main>
        <div className={styles.metrics}>
          {[
            "Consultorios",
            "Profesionales activos",
            "Planes",
            "Suscripciones activas",
          ].map((name, i) => (
            <button
              key={name}
              aria-pressed={tab === i}
              onClick={() => navigate(i)}
            >
              <span>
                <Icon i={i} />
              </span>
              <div>
                {name}
                <b>{metrics[i]}</b>
              </div>
            </button>
          ))}
        </div>
        <section>
          <div className={styles.heading}>
            <h1>{tabs[tab]}</h1>
            {tab !== 3 && (
              <button
                onClick={() => open({ action: ["create", "add", "plan"][tab] })}
              >
                ＋ {actions[tab]}
              </button>
            )}
          </div>
          <div className={styles.tools}>
            <div>
              <Icon i={4} />
              <input
                type="search"
                aria-label="Buscar"
                placeholder={
                  [
                    "Buscar consultorio o usuario",
                    "Buscar usuario o consultorio",
                    "Buscar plan",
                    "Buscar consultorio o plan",
                  ][tab]
                }
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            {tab !== 2 && (
              <select
                aria-label="Filtrar"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">
                  {tab === 1 ? "Todos los consultorios" : "Todos los estados"}
                </option>
                {tab === 1
                  ? tenants.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.name}
                      </option>
                    ))
                  : Object.entries(states).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
              </select>
            )}
          </div>
          {!modal && warning}
          {notice && <p role="status">{notice}</p>}
          <div className={styles.scroll}>
            <table>
              <thead>
                <tr>
                  {[
                    ["Consultorio", "Equipo", "Plan", "Suscripción"],
                    ["Usuario", "Consultorio", "Rol", "Acceso"],
                    ["Plan", "Precio mensual", "Consultorios"],
                    ["Consultorio", "Plan", "Renovación", "Estado"],
                  ][tab].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r._id}>
                    {tab === 1 ? (
                      <>
                        <td>{r._id}</td>
                        <td>{tenant(r.tenantId)?.name}</td>
                        <td>
                          {r.role === "owner" ? "Titular" : "Profesional"}
                        </td>
                        <td>
                          {tenant(r.tenantId)?.status === "suspended" ? (
                            <Badge status="suspended">Suspendido</Badge>
                          ) : (
                            <Badge status={r.active ? "active" : "suspended"}>
                              {r.active ? "Activo" : "Inactivo"}
                            </Badge>
                          )}
                        </td>
                        <td>
                          {r.professionalId === "professional" ? (
                            "Cuenta inicial"
                          ) : (
                            <button
                              className={styles.link}
                              onClick={() =>
                                open({
                                  action: "toggle",
                                  id: r.professionalId,
                                  tenantId: r.tenantId,
                                  active: !r.active,
                                  user: r._id,
                                })
                              }
                            >
                              {r.active ? "Desactivar" : "Activar"}
                            </button>
                          )}
                        </td>
                      </>
                    ) : tab === 2 ? (
                      <>
                        <td>{r.name}</td>
                        <td>{money(r.price)}</td>
                        <td>
                          {tenants.filter((t) => t.planId === r._id).length}
                        </td>
                        <td>
                          <button
                            className={styles.link}
                            onClick={() => open({ action: "plan", id: r._id })}
                          >
                            Editar
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          {r.name}
                          <small>
                            {team(r).find((m) => m.role === "owner")?._id}
                          </small>
                        </td>
                        {tab === 0 && (
                          <td>
                            <button
                              className={styles.link}
                              onClick={() => {
                                navigate(1);
                                setFilter(r._id);
                              }}
                            >
                              {team(r).length} · Ver equipo
                            </button>
                          </td>
                        )}
                        <td>{plan(r)?.name || "Sin plan"}</td>
                        {tab === 3 && <td>{date(r.renewal)}</td>}
                        <td>
                          <Badge status={r.status} />
                        </td>
                        <td>
                          {tab === 0 && (
                            <button
                              className={styles.link}
                              onClick={() => add(r._id)}
                            >
                              ＋ Profesional
                            </button>
                          )}
                          <button
                            className={styles.link}
                            onClick={() => edit(r)}
                          >
                            Editar
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!list.length && (
            <p className={styles.empty}>
              {!plans.length && tab === 2
                ? "Creá el primer plan para asignarlo a un consultorio."
                : "No hay resultados para esta búsqueda."}
            </p>
          )}
        </section>
      </main>
      {modal && (
        <Modal close={() => !busy && open(null)}>
          <form onSubmit={submit}>
            <h2 id="title">{titles[action]}</h2>
            {action === "password" ? (
              <>
                <p>
                  Guardá estos datos antes de cerrar. La contraseña se muestra
                  una sola vez.
                </p>
                <label>
                  Usuario
                  <input readOnly value={modal.username} />
                </label>
                <label>
                  Contraseña
                  <input
                    readOnly
                    value={modal.password}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              </>
            ) : (
              <>
                {action === "toggle" && (
                  <p>
                    Vas a {modal.active ? "activar" : "desactivar"} el acceso de{" "}
                    <b>{modal.user}</b> en {record.name}. Se cerrará su sesión
                    actual.
                  </p>
                )}
                {action === "add" && (
                  <label>
                    Consultorio
                    <select
                      required
                      name="tenantId"
                      defaultValue={modal.tenantId || filter || ""}
                    >
                      <option value="">Seleccioná un consultorio</option>
                      {tenants.map((t) => (
                        <option key={t._id} value={t._id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {["create", "subscription", "plan"].includes(action) && (
                  <label>
                    {action === "plan"
                      ? "Nombre del plan"
                      : "Nombre del consultorio"}
                    <input
                      name="name"
                      required
                      maxLength={80}
                      defaultValue={current?.name || record?.name}
                    />
                  </label>
                )}
                {["create", "add"].includes(action) && (
                  <label>
                    {action === "create"
                      ? "Usuario titular"
                      : "Usuario profesional"}
                    <input
                      name="username"
                      autoComplete="off"
                      required
                      maxLength={80}
                    />
                  </label>
                )}
                {action === "plan" && (
                  <label>
                    Precio mensual en UYU
                    <input
                      type="number"
                      name="price"
                      min="0"
                      max="100000000"
                      required
                      defaultValue={current?.price}
                    />
                  </label>
                )}
                {["create", "subscription"].includes(action) && (
                  <>
                    <label>
                      Plan
                      <select name="planId" defaultValue={record?.planId}>
                        <option value="">Sin plan</option>
                        {plans.map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.name} · {money(p.price)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Estado
                      <select name="status" defaultValue={record?.status}>
                        {Object.entries(states).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Próxima renovación
                      <input
                        name="renewal"
                        type="date"
                        defaultValue={record?.renewal}
                      />
                    </label>
                    <small>
                      La renovación es manual. Suspender bloquea el acceso del
                      equipo y pausa los envíos programados.
                    </small>
                  </>
                )}
              </>
            )}
            {warning}
            <div className={styles.buttons}>
              <button
                type="button"
                disabled={busy}
                className={styles.link}
                onClick={() => open(null)}
              >
                {action === "password" ? "Cerrar" : "Cancelar"}
              </button>
              {action !== "password" && (
                <button disabled={busy}>
                  {busy
                    ? "Guardando…"
                    : action === "toggle"
                      ? "Confirmar"
                      : "Guardar"}
                </button>
              )}
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
