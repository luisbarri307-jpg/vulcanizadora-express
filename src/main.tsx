import React, { useState, useEffect, useRef, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  CarFront,
  ClipboardList,
  FileCheck2,
  CalendarDays,
  Package,
  ChartNoAxesCombined,
  Bell,
  ArrowUpRight,
  ArrowRight,
  Plus,
  Search,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
  Download,
  Settings2,
  Wrench,
  Sparkles,
  Box,
  Wallet,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow/latin-700.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import {
  seed,
  today,
  money,
  amount,
  totals,
  reserve,
  advance,
  stages,
  stockChange,
} from "./domain.mjs";
import "./style.css";
import { parseStoredData } from "./storage.mjs";
const CarStage = lazy(() => import("./CarStage"));
type State = ReturnType<typeof seed>;
type Order = State["orders"][number];
const STORE = "taller-express-nuevo:demo:v1";
const menu = [
  { id: "inicio", name: "Centro de control", icon: LayoutDashboard },
  { id: "vehiculos", name: "Vehículos", icon: CarFront },
  { id: "ordenes", name: "Órdenes de trabajo", icon: ClipboardList },
  { id: "cotizaciones", name: "Cotizaciones", icon: FileCheck2 },
  { id: "agenda", name: "Agenda", icon: CalendarDays },
  { id: "inventario", name: "Inventario", icon: Package },
  { id: "reportes", name: "Reportes y caja", icon: ChartNoAxesCombined },
  { id: "notificaciones", name: "Notificaciones", icon: Bell },
  { id: "asistente", name: "Asistente IA", icon: Sparkles },
  { id: "visor", name: "Estudio 3D", icon: Box },
  { id: "ajustes", name: "Configuración", icon: Settings2 },
];
function readData(): { data: State; error: string } {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return { data: seed(), error: "" };
    const data = parseStoredData(raw);
    return { data, error: "" };
  } catch {
    return {
      data: seed(),
      error:
        "No se pudieron recuperar los datos locales. Se muestra una sesión de ejemplo; no se sobrescribirá la información guardada.",
    };
  }
}
function App() {
  const [initial] = useState(readData);
  const [data, setData] = useState<State>(initial.data);
  const [storageError, setStorageError] = useState(initial.error);
  const [page, setPage] = useState(() =>
    menu.some((x) => x.id === location.hash.slice(1))
      ? location.hash.slice(1)
      : "inicio",
  );
  const [mobile, setMobile] = useState(false);
  const [narrow, setNarrow] = useState(
    () => matchMedia("(max-width: 1000px)").matches,
  );
  const closeMenu = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [vehicleId, setVehicleId] = useState("v1");
  const [day, setDay] = useState(today());
  const [month, setMonth] = useState(today().slice(0, 7));
  const [orderFilter, setOrderFilter] = useState("Todas");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const media = matchMedia("(max-width: 1000px)");
    const changed = () => {
      setNarrow(media.matches);
      setMobile(false);
    };
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  useEffect(() => {
    if (!mobile) return;
    closeMenu.current?.focus({ preventScroll: true });
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobile(false);
        requestAnimationFrame(() =>
          menuButton.current?.focus({ preventScroll: true }),
        );
      }
    };
    addEventListener("keydown", escape);
    return () => removeEventListener("keydown", escape);
  }, [mobile]);
  useEffect(() => {
    const fn = () => {
      const route = location.hash.slice(1);
      setPage(menu.some((x) => x.id === route) ? route : "inicio");
      setQuery("");
      setMobile(false);
    };
    addEventListener("hashchange", fn);
    return () => removeEventListener("hashchange", fn);
  }, []);
  useEffect(() => {
    if (initial.error) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(data));
      setStorageError("");
    } catch {
      setStorageError(
        "No fue posible guardar en este navegador. Exporta una copia antes de cerrar.",
      );
    }
  }, [data, initial.error]);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  const go = (id: string) => {
    location.hash = id;
    setPage(id);
    setQuery("");
    setMobile(false);
  };
  const open = (kind: string) => {
    setError("");
    setModal(kind);
  };
  const vehicle = (id: string) => data.vehicles.find((v) => v.id === id);
  const selected = vehicle(vehicleId) || data.vehicles[0];
  const active = data.orders.filter((o) => o.stage !== "Entregado");
  const pending = data.quotes.filter((q) => q.status === "Pendiente");
  const low = data.inventory.filter((p) => p.stock < p.min);
  const unread = data.notifications.filter((n) => !n.read).length;
  const periodLedger = data.ledger.filter((x) => x.date.startsWith(month));
  const balance = totals(periodLedger);
  const commit = (fn: (s: State) => State, message: string) => {
    try {
      setData(fn(data));
      setToast(message);
    } catch (e) {
      setToast((e as Error).message);
    }
  };
  const search = (text: string) =>
    text.toLocaleLowerCase("es").includes(query.toLocaleLowerCase("es"));
  const notify = (s: State, text: string) => [
    { id: crypto.randomUUID(), text, read: false },
    ...s.notifications,
  ];
  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Taller_Express-demo-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setToast("Copia de la demostración exportada.");
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const v = (key: string) => String(form.get(key) || "").trim();
    const id = crypto.randomUUID();
    try {
      const required: Record<string, string[]> = {
        vehiculo: ["name", "owner", "plate", "color"],
        orden: ["vehicle", "service"],
        cita: ["vehicle", "date", "time", "resource", "service"],
        movimiento: ["date", "concept", "type", "amount"],
        cotizacion: ["order", "concept", "amount"],
      };
      if ((required[modal] || []).some((key) => !v(key)))
        throw Error("Completa los campos; no pueden contener solo espacios.");
      if (
        ["orden", "cita"].includes(modal) &&
        !data.vehicles.some((x) => x.id === v("vehicle"))
      )
        throw Error("Selecciona un vehículo registrado.");
      let next = data;
      if (modal === "vehiculo") {
        if (
          data.vehicles.some(
            (x) => x.plate.toUpperCase() === v("plate").toUpperCase(),
          )
        )
          throw Error("Esa placa ya está registrada.");
        next = {
          ...data,
          vehicles: [
            ...data.vehicles,
            {
              id,
              name: v("name"),
              owner: v("owner"),
              plate: v("plate").toUpperCase(),
              km: Number(v("km")),
              color: v("color"),
            },
          ],
        };
      }
      if (modal === "orden") {
        const order = {
          id: `OT-${String(data.orders.length + 1).padStart(3, "0")}`,
          vehicle: v("vehicle"),
          service: v("service"),
          stage: "Recepción",
          mechanic: v("mechanic"),
          date: today(),
          notes: v("notes"),
        };
        next = {
          ...data,
          orders: [order, ...data.orders],
          notifications: notify(data, `${order.id}: nueva orden recibida.`),
        };
      }
      if (modal === "cita") {
        const slot = reserve(data.appointments, {
          vehicle: v("vehicle"),
          date: v("date"),
          time: v("time"),
          resource: v("resource"),
          service: v("service"),
        });
        next = { ...data, appointments: [...data.appointments, slot] };
      }
      if (modal === "movimiento")
        next = {
          ...data,
          ledger: [
            {
              id,
              date: v("date"),
              concept: v("concept"),
              type: v("type"),
              cents: amount(v("amount")),
            },
            ...data.ledger,
          ],
        };
      if (modal === "cotizacion") {
        const order = data.orders.find((o) => o.id === v("order"));
        if (
          !order ||
          !["Recepción", "Diagnóstico", "Cotización"].includes(order.stage)
        )
          throw Error("Elige una orden que aún no esté autorizada.");
        if (
          data.quotes.some(
            (q) => q.order === order.id && q.status !== "Rechazada",
          )
        )
          throw Error("La orden ya tiene una cotización vigente.");
        next = {
          ...data,
          quotes: [
            ...data.quotes,
            {
              id: `COT-${String(data.quotes.length + 1).padStart(3, "0")}`,
              order: order.id,
              concept: v("concept"),
              cents: amount(v("amount")),
              status: "Pendiente",
            },
          ],
          orders: data.orders.map((o) =>
            o.id === order.id ? { ...o, stage: "Cotización" } : o,
          ),
        };
      }
      setData(next);
      setModal("");
      setToast("Guardado en esta demostración.");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function approve(id: string, status: string) {
    commit((s) => {
      const q = s.quotes.find((x) => x.id === id);
      if (!q || q.status !== "Pendiente")
        throw Error("Esta cotización ya fue resuelta.");
      return {
        ...s,
        quotes: s.quotes.map((x) => (x.id === id ? { ...x, status } : x)),
        orders:
          status === "Autorizada"
            ? s.orders.map((o) =>
                o.id === q.order &&
                ["Recepción", "Diagnóstico", "Cotización"].includes(o.stage)
                  ? { ...o, stage: "Autorizado" }
                  : o,
              )
            : s.orders,
        notifications: notify(
          s,
          `${q.order}: cotización ${status.toLowerCase()} en la demo.`,
        ),
      };
    }, `Cotización ${status.toLowerCase()} en la demo.`);
  }
  const OrderRows = ({ orders }: { orders: Order[] }) => (
    <div className="order-list">
      {orders.length ? (
        orders.map((o) => (
          <div className="order-row" key={o.id}>
            <div className="order-number">{o.id}</div>
            <div className="order-identity">
              <strong>
                {vehicle(o.vehicle)?.name || "Vehículo no disponible"}
              </strong>
              <span>{o.service}</span>
            </div>
            <span className={"status " + (o.stage === "Listo" ? "ready" : "")}>
              {o.stage}
            </span>
            <button
              className="round"
              aria-label={`Ver ${o.id}`}
              onClick={() => {
                setVehicleId(o.vehicle);
                go("vehiculos");
              }}
            >
              <ArrowUpRight size={18} />
            </button>
          </div>
        ))
      ) : (
        <Empty text="No hay órdenes que coincidan." />
      )}
    </div>
  );
  const VehicleSelect = () => (
    <label>
      Vehículo
      <select name="vehicle" defaultValue={selected?.id} required>
        {data.vehicles.map((v) => (
          <option value={v.id} key={v.id}>
            {v.name} · {v.plate}
          </option>
        ))}
      </select>
    </label>
  );
  const title = menu.find((x) => x.id === page)?.name || "Centro de control";
  return (
    <div className="app-shell">
      <a
        href="#contenido"
        className="skip"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("contenido")?.focus();
        }}
      >
        Saltar al contenido
      </a>
      <aside
        className={"sidebar " + (mobile ? "is-open" : "")}
        inert={narrow && !mobile}
      >
        <a
          className="brand"
          href="#inicio"
          onClick={(e) => {
            e.preventDefault();
            go("inicio");
          }}
        >
          <img src="/icon.svg" alt="" />
          <span>
            TALLER
            <span>
              EXPRESS <b>2.0</b>
            </span>
          </span>
        </a>
        <div className="workspace-label">
          Gestión automotriz <span>Nuevo</span>
        </div>
        <button
          className="close-menu icon-button"
          ref={closeMenu}
          aria-label="Cerrar menú"
          onClick={() => setMobile(false)}
        >
          <X />
        </button>
        <nav aria-label="Navegación principal">
          {menu.map((m, i) => (
            <React.Fragment key={m.id}>
              {i === 1 && <div className="nav-label">Operación</div>}
              {i === 8 && <div className="nav-label">Herramientas</div>}
              <a
                href={"#" + m.id}
                className={page === m.id ? "active" : ""}
                aria-current={page === m.id ? "page" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  go(m.id);
                }}
              >
                <m.icon size={18} />
                <span>{m.name}</span>
                {m.id === "notificaciones" && unread > 0 && (
                  <b className="nav-count">{unread}</b>
                )}
              </a>
            </React.Fragment>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="avatar">TE</span>
          <div>
            <strong>Espacio de demostración</strong>
            <small>Datos solo en este navegador</small>
          </div>
        </div>
      </aside>
      {mobile && (
        <button
          className="menu-shade"
          aria-label="Cerrar navegación"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="main-shell" inert={narrow && mobile}>
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-toggle"
              ref={menuButton}
              aria-label="Abrir menú"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <span>Taller Express</span>
            <span className="slash">/</span>
            <strong>{title}</strong>
          </div>
          <div className="top-tools">
            <span className="demo-dot">Demo independiente</span>
            <button
              className="icon-button notification-button"
              aria-label={`Notificaciones, ${unread} sin leer`}
              onClick={() => go("notificaciones")}
            >
              <Bell size={19} />
              {unread > 0 && <i />}
            </button>
            <span className="avatar small">TE</span>
          </div>
        </header>
        <main id="contenido" tabIndex={-1}>
          {storageError && (
            <div className="error-banner" role="alert">
              {storageError}
              <button onClick={exportData}>Exportar copia</button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {page === "inicio"
                  ? "PRECISIÓN EN CADA DETALLE"
                  : "TALLER EXPRESS / OPERACIÓN"}
              </div>
              <h1>
                {page === "inicio" ? (
                  <>
                    Tu taller. <em>Bajo control.</em>
                  </>
                ) : (
                  title
                )}
              </h1>
              <p>
                {page === "inicio"
                  ? "Cada vehículo, cada servicio y el siguiente paso. En un solo lugar."
                  : page === "asistente"
                    ? "Una segunda mirada para preparar la revisión técnica."
                    : "Espacio de demostración · sin conexión a datos de clientes reales."}
              </p>
            </div>
            {["inicio", "ordenes"].includes(page) ? (
              <button className="primary" onClick={() => open("orden")}>
                <Plus size={18} /> Nueva orden
              </button>
            ) : page === "vehiculos" ? (
              <button className="primary" onClick={() => open("vehiculo")}>
                <Plus size={18} /> Registrar vehículo
              </button>
            ) : page === "agenda" ? (
              <button className="primary" onClick={() => open("cita")}>
                <Plus size={18} /> Agendar cita
              </button>
            ) : page === "cotizaciones" ? (
              <button className="primary" onClick={() => open("cotizacion")}>
                <Plus size={18} /> Nueva cotización
              </button>
            ) : page === "reportes" ? (
              <button className="primary" onClick={() => open("movimiento")}>
                <Plus size={18} /> Registrar movimiento
              </button>
            ) : null}
          </div>
          {page === "inicio" && (
            <>
              <div className="overview-grid">
                <section className="garage panel">
                  <div className="panel-heading">
                    <div>
                      <span className="section-kicker">BAHÍA DIGITAL</span>
                      <h2>El detalle hace la diferencia.</h2>
                    </div>
                    <span className="tag-outline">Visor 3D</span>
                  </div>
                  <Suspense
                    fallback={
                      <div className="stage-loading">
                        Preparando el estudio…
                      </div>
                    }
                  >
                    <CarStage />
                  </Suspense>
                  <div className="garage-bottom">
                    <div>
                      <span className="live-mark" />
                      <strong>Estudio del vehículo</strong>
                      <small>Explora el modelo desde cualquier ángulo</small>
                    </div>
                    <button onClick={() => go("visor")} className="text-link">
                      Abrir estudio <ArrowUpRight size={18} />
                    </button>
                  </div>
                </section>
                <section className="attention panel">
                  <div className="panel-heading">
                    <h2>Próximo paso</h2>
                    <span className="tiny">Operación demo</span>
                  </div>
                  <div className="focus-count">
                    <span>{String(pending.length).padStart(2, "0")}</span>
                    <div>
                      cotización{pending.length === 1 ? "" : "es"}
                      <br />
                      por autorizar
                    </div>
                  </div>
                  <p>Confirma el presupuesto antes de iniciar la reparación.</p>
                  <button
                    className="attention-action"
                    onClick={() => go("cotizaciones")}
                  >
                    Revisar cotizaciones <ArrowRight size={18} />
                  </button>
                  <div className="attention-divider" />
                  <button
                    className="signal-row"
                    onClick={() => go("inventario")}
                  >
                    <Package size={18} />
                    <span>
                      <strong>
                        {low.length} refacción{low.length === 1 ? "" : "es"} con
                        stock bajo
                      </strong>
                      <small>Revisar existencias</small>
                    </span>
                    <ArrowUpRight size={16} />
                  </button>
                  <button className="signal-row" onClick={() => go("ordenes")}>
                    <CheckCircle2 size={18} />
                    <span>
                      <strong>
                        {data.orders.filter((o) => o.stage === "Listo").length}{" "}
                        vehículo listo para entrega
                      </strong>
                      <small>Coordinar salida</small>
                    </span>
                    <ArrowUpRight size={16} />
                  </button>
                </section>
              </div>
              <section
                className="metrics-strip"
                aria-label="Resumen de demostración"
              >
                <Metric
                  title="Órdenes activas"
                  value={String(active.length).padStart(2, "0")}
                  sub="En seguimiento"
                />
                <Metric
                  title="Citas de hoy"
                  value={String(
                    data.appointments.filter(
                      (a) => a.date === today() && a.status === "Confirmada",
                    ).length,
                  ).padStart(2, "0")}
                  sub="Confirmadas"
                />
                <Metric
                  title="Ingresos del mes"
                  value={money(
                    totals(
                      data.ledger.filter((m) =>
                        m.date.startsWith(today().slice(0, 7)),
                      ),
                    ).income,
                  )}
                  sub="Cobros registrados · MXN"
                />
                <Metric
                  title="Vehículos registrados"
                  value={String(data.vehicles.length).padStart(2, "0")}
                  sub="Expedientes de ejemplo"
                />
              </section>
              <div className="bottom-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>
                      En el taller{" "}
                      <span className="muted-count">{active.length}</span>
                    </h2>
                    <button className="text-link" onClick={() => go("ordenes")}>
                      Ver órdenes <ArrowUpRight size={16} />
                    </button>
                  </div>
                  <OrderRows orders={active.slice(0, 3)} />
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Agenda de hoy</h2>
                    <button
                      className="text-link"
                      onClick={() => go("agenda")}
                      aria-label="Abrir agenda"
                    >
                      <ArrowUpRight size={18} />
                    </button>
                  </div>
                  <div className="agenda-preview">
                    {data.appointments
                      .filter(
                        (a) => a.date === today() && a.status === "Confirmada",
                      )
                      .sort((a, b) => a.time.localeCompare(b.time))
                      .slice(0, 3)
                      .map((a) => (
                        <div className="appointment-row" key={a.id}>
                          <time>{a.time}</time>
                          <div>
                            <strong>{a.service}</strong>
                            <span>
                              {vehicle(a.vehicle)?.name} · {a.resource}
                            </span>
                          </div>
                        </div>
                      ))}
                    {!data.appointments.some(
                      (a) => a.date === today() && a.status === "Confirmada",
                    ) && (
                      <Empty text="Hoy no hay citas. Puedes agendar la primera." />
                    )}
                  </div>
                </section>
              </div>
            </>
          )}
          {page === "ordenes" && (
            <>
              <div className="toolbar">
                <SearchField query={query} setQuery={setQuery} />
                <label className="inline-label">
                  Etapa
                  <select
                    value={orderFilter}
                    onChange={(e) => setOrderFilter(e.target.value)}
                  >
                    <option>Todas</option>
                    {stages.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="work-grid">
                {data.orders
                  .filter(
                    (o) =>
                      (orderFilter === "Todas" || o.stage === orderFilter) &&
                      search(
                        `${o.id} ${o.service} ${vehicle(o.vehicle)?.name} ${vehicle(o.vehicle)?.plate}`,
                      ),
                  )
                  .map((o) => (
                    <article className="work-card panel" key={o.id}>
                      <div className="card-top">
                        <span className="mono">{o.id}</span>
                        <span className="status">{o.stage}</span>
                      </div>
                      <h2>{vehicle(o.vehicle)?.name}</h2>
                      <p>{o.service}</p>
                      <div className="work-meta">
                        <span>{vehicle(o.vehicle)?.plate}</span>
                        <span>{o.mechanic}</span>
                      </div>
                      <div
                        className="step-track"
                        aria-label={`Etapa ${stages.indexOf(o.stage) + 1} de 8`}
                      >
                        {stages.map((s, i) => (
                          <i
                            key={s}
                            className={
                              i <= stages.indexOf(o.stage) ? "complete" : ""
                            }
                            title={s}
                          />
                        ))}
                      </div>
                      <p className="notes">{o.notes || "Sin observaciones."}</p>
                      <button
                        disabled={o.stage === "Entregado"}
                        onClick={() =>
                          commit(
                            (s) => ({
                              ...s,
                              orders: s.orders.map((x) =>
                                x.id === o.id ? advance(x, s.quotes) : x,
                              ),
                            }),
                            "Etapa actualizada.",
                          )
                        }
                        className="secondary full"
                      >
                        {o.stage === "Entregado"
                          ? "Orden terminada"
                          : `Avanzar a ${stages[stages.indexOf(o.stage) + 1]}`}
                        <ArrowRight size={16} />
                      </button>
                    </article>
                  ))}
              </div>
              {!data.orders.some(
                (o) =>
                  (orderFilter === "Todas" || o.stage === orderFilter) &&
                  search(
                    `${o.id} ${o.service} ${vehicle(o.vehicle)?.name} ${vehicle(o.vehicle)?.plate}`,
                  ),
              ) && <Empty text="No hay órdenes para esta búsqueda." />}
            </>
          )}
          {page === "vehiculos" && (
            <>
              <SearchField query={query} setQuery={setQuery} />
              <div className="vehicle-layout">
                <section className="vehicle-list">
                  {data.vehicles
                    .filter((v) => search(`${v.name} ${v.plate} ${v.owner}`))
                    .map((v) => (
                      <button
                        className={
                          "vehicle-select " +
                          (selected?.id === v.id ? "selected" : "")
                        }
                        key={v.id}
                        onClick={() => setVehicleId(v.id)}
                      >
                        <CarFront size={28} />
                        <span>
                          <strong>{v.name}</strong>
                          <small>
                            {v.plate} · {v.owner}
                          </small>
                        </span>
                        <ChevronRight size={18} />
                      </button>
                    ))}
                  {!data.vehicles.some((v) =>
                    search(`${v.name} ${v.plate} ${v.owner}`),
                  ) && <Empty text="No se encontraron vehículos." />}
                </section>
                {selected && (
                  <section className="panel vehicle-detail">
                    <div className="panel-heading">
                      <h2>{selected.name}</h2>
                      <span className="plate">{selected.plate}</span>
                    </div>
                    <dl>
                      <div>
                        <dt>Propietario</dt>
                        <dd>{selected.owner}</dd>
                      </div>
                      <div>
                        <dt>Kilometraje</dt>
                        <dd>{selected.km.toLocaleString("es-MX")} km</dd>
                      </div>
                      <div>
                        <dt>Color</dt>
                        <dd>{selected.color}</dd>
                      </div>
                      <div>
                        <dt>Órdenes registradas</dt>
                        <dd>
                          {
                            data.orders.filter((o) => o.vehicle === selected.id)
                              .length
                          }
                        </dd>
                      </div>
                    </dl>
                    <h3>Historial de servicio</h3>
                    <OrderRows
                      orders={data.orders.filter(
                        (o) => o.vehicle === selected.id,
                      )}
                    />
                    <button className="secondary" onClick={() => open("orden")}>
                      <Plus size={16} /> Crear orden para este vehículo
                    </button>
                  </section>
                )}
              </div>
            </>
          )}
          {page === "cotizaciones" && (
            <>
              <div className="notice">
                <FileCheck2 size={18} />
                Las autorizaciones aquí son simuladas. No se contacta a ningún
                cliente ni se realiza ningún cobro.
              </div>
              <div className="work-grid">
                {data.quotes.map((q) => (
                  <article className="panel quote-card" key={q.id}>
                    <div className="card-top">
                      <span className="mono">
                        {q.id} / {q.order}
                      </span>
                      <span
                        className={
                          "status " + (q.status === "Autorizada" ? "ready" : "")
                        }
                      >
                        {q.status}
                      </span>
                    </div>
                    <h2>
                      {
                        vehicle(
                          data.orders.find((o) => o.id === q.order)?.vehicle ||
                            "",
                        )?.name
                      }
                    </h2>
                    <p>{q.concept}</p>
                    <div className="quote-price">
                      {money(q.cents)} <small>MXN</small>
                    </div>
                    {q.status === "Pendiente" ? (
                      <div className="button-row">
                        <button
                          className="secondary"
                          onClick={() => approve(q.id, "Rechazada")}
                        >
                          Rechazar
                        </button>
                        <button
                          className="primary"
                          onClick={() => approve(q.id, "Autorizada")}
                        >
                          <Check size={17} /> Autorizar demo
                        </button>
                      </div>
                    ) : (
                      <p className="tiny">
                        Resolución registrada en esta demostración.
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
          {page === "agenda" && (
            <>
              <div className="toolbar">
                <div className="date-controls">
                  <button
                    aria-label="Día anterior"
                    onClick={() => setDay(shiftDay(day, -1))}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <label>
                    Fecha
                    <input
                      type="date"
                      value={day}
                      onChange={(e) => e.target.value && setDay(e.target.value)}
                    />
                  </label>
                  <button
                    aria-label="Día siguiente"
                    onClick={() => setDay(shiftDay(day, 1))}
                  >
                    <ChevronRight size={18} />
                  </button>
                  <button onClick={() => setDay(today())}>Hoy</button>
                </div>
                <span className="tiny">Citas de 30 minutos · 09:00–18:00</span>
              </div>
              <div className="schedule-grid">
                {["Bahía 01", "Bahía 02"].map((resource) => (
                  <section className="panel schedule" key={resource}>
                    <div className="panel-heading">
                      <h2>{resource}</h2>
                      <Wrench size={18} />
                    </div>
                    {data.appointments
                      .filter((a) => a.date === day && a.resource === resource)
                      .sort((a, b) => a.time.localeCompare(b.time))
                      .map((a) => (
                        <div
                          className={
                            "schedule-slot " +
                            (a.status === "Cancelada" ? "cancelled" : "")
                          }
                          key={a.id}
                        >
                          <time>{a.time}</time>
                          <div>
                            <strong>{a.service}</strong>
                            <span>
                              {vehicle(a.vehicle)?.name} ·{" "}
                              {vehicle(a.vehicle)?.plate}
                            </span>
                            <small>{a.status}</small>
                          </div>
                          {a.status === "Confirmada" && (
                            <button
                              className="text-link"
                              onClick={() =>
                                commit(
                                  (s) => ({
                                    ...s,
                                    appointments: s.appointments.map((x) =>
                                      x.id === a.id
                                        ? { ...x, status: "Cancelada" }
                                        : x,
                                    ),
                                  }),
                                  "Cita cancelada. El horario vuelve a estar disponible.",
                                )
                              }
                            >
                              Cancelar
                            </button>
                          )}
                        </div>
                      ))}
                    {!data.appointments.some(
                      (a) => a.date === day && a.resource === resource,
                    ) && (
                      <Empty text="Bahía disponible. Agenda la primera cita del día." />
                    )}
                  </section>
                ))}
              </div>
            </>
          )}
          {page === "inventario" && (
            <>
              <div className="toolbar">
                <SearchField query={query} setQuery={setQuery} />
                <span>{low.length} por debajo del mínimo</span>
              </div>
              <section className="panel inventory-list">
                {data.inventory
                  .filter((p) => search(`${p.name} ${p.sku}`))
                  .map((p) => (
                    <div className="inventory-row" key={p.id}>
                      <Package size={23} />
                      <div>
                        <strong>{p.name}</strong>
                        <span>
                          {p.sku} · Mínimo: {p.min} unidades
                        </span>
                      </div>
                      <span
                        className={"stock " + (p.stock < p.min ? "low" : "")}
                      >
                        {p.stock}
                        <small>unidades</small>
                      </span>
                      <div className="stock-actions">
                        <button
                          aria-label={`Consumir una unidad de ${p.name}`}
                          disabled={p.stock === 0}
                          onClick={() =>
                            commit(
                              (s) => ({
                                ...s,
                                inventory: s.inventory.map((x) =>
                                  x.id === p.id ? stockChange(x, -1) : x,
                                ),
                              }),
                              "Consumo registrado en la demo.",
                            )
                          }
                        >
                          −
                        </button>
                        <button
                          aria-label={`Agregar una unidad de ${p.name}`}
                          onClick={() =>
                            commit(
                              (s) => ({
                                ...s,
                                inventory: s.inventory.map((x) =>
                                  x.id === p.id ? stockChange(x, 1) : x,
                                ),
                              }),
                              "Entrada registrada en la demo.",
                            )
                          }
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
              </section>
              {!data.inventory.some((p) => search(`${p.name} ${p.sku}`)) && (
                <Empty text="No hay refacciones para esta búsqueda." />
              )}
            </>
          )}
          {page === "reportes" && (
            <>
              <div className="toolbar">
                <label className="inline-label">
                  Periodo
                  <input
                    type="month"
                    value={month}
                    onChange={(e) => e.target.value && setMonth(e.target.value)}
                  />
                </label>
                <button className="secondary" onClick={exportData}>
                  <Download size={16} /> Exportar copia
                </button>
              </div>
              <section className="metrics-strip finance">
                <Metric
                  title="Ingresos cobrados"
                  value={money(balance.income)}
                  sub="MXN"
                />
                <Metric
                  title="Gastos registrados"
                  value={money(balance.expense)}
                  sub="MXN"
                />
                <Metric
                  title="Balance de caja"
                  value={money(balance.balance)}
                  sub="Ingresos menos gastos · no es utilidad fiscal"
                />
              </section>
              <div className="bottom-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Movimientos del periodo</h2>
                    <Wallet size={19} />
                  </div>
                  {periodLedger.length ? (
                    periodLedger.map((m) => (
                      <div className="ledger-row" key={m.id}>
                        <span className="ledger-sign">
                          {m.type === "Ingreso" ? "+" : "−"}
                        </span>
                        <div>
                          <strong>{m.concept}</strong>
                          <span>
                            {m.date} · {m.type}
                          </span>
                        </div>
                        <b>{money(m.cents)}</b>
                      </div>
                    ))
                  ) : (
                    <Empty text="No hay movimientos en este periodo." />
                  )}
                </section>
                <section className="panel report-summary">
                  <h2>Distribución de órdenes</h2>
                  <p>
                    Estado actual de todas las órdenes, sin filtro de fecha.
                  </p>
                  {stages.map((stage) => {
                    const count = data.orders.filter(
                      (o) => o.stage === stage,
                    ).length;
                    return (
                      <div className="bar-row" key={stage}>
                        <div>
                          <span>{stage}</span>
                          <b>{count}</b>
                        </div>
                        <div className="bar-track">
                          <i
                            style={{
                              width: `${data.orders.length ? (count / data.orders.length) * 100 : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </section>
              </div>
            </>
          )}
          {page === "notificaciones" && (
            <section className="panel">
              <div className="panel-heading">
                <h2>{unread} sin leer</h2>
                <button
                  className="secondary"
                  disabled={!unread}
                  onClick={() =>
                    commit(
                      (s) => ({
                        ...s,
                        notifications: s.notifications.map((n) => ({
                          ...n,
                          read: true,
                        })),
                      }),
                      "Notificaciones marcadas como leídas.",
                    )
                  }
                >
                  <Check size={16} /> Marcar todas
                </button>
              </div>
              {data.notifications.map((n) => (
                <div
                  className={"notification-row " + (n.read ? "read" : "")}
                  key={n.id}
                >
                  <Bell size={19} />
                  <p>{n.text}</p>
                  <button
                    className="text-link"
                    disabled={n.read}
                    onClick={() =>
                      commit(
                        (s) => ({
                          ...s,
                          notifications: s.notifications.map((x) =>
                            x.id === n.id ? { ...x, read: true } : x,
                          ),
                        }),
                        "Marcada como leída.",
                      )
                    }
                  >
                    {n.read ? "Leída" : "Marcar leída"}
                  </button>
                </div>
              ))}
            </section>
          )}
          {page === "visor" && (
            <section className="panel large-viewer">
              <div className="panel-heading">
                <div>
                  <h2>Estudio automotriz</h2>
                  <p>Giro libre · iluminación de estudio · geometría 3D</p>
                </div>
                <Box size={22} />
              </div>
              <Suspense
                fallback={
                  <div className="stage-loading">Preparando el modelo…</div>
                }
              >
                <CarStage />
              </Suspense>
              <p className="model-credit">
                Modelo «Car Concept», Eric Chadwick / Darmstadt Graphics Group ·
                CC BY 4.0. Pintura e iluminación adaptadas. No representa el
                vehículo de un cliente.{" "}
                <a href="/models/LICENCIA.md" target="_blank" rel="noreferrer">
                  Créditos del modelo
                </a>
              </p>
            </section>
          )}
          {page === "asistente" && (
            <section className="panel assistant-panel">
              <div className="assistant-symbol">
                <Sparkles size={32} />
              </div>
              <h2>
                Un buen diagnóstico
                <br />
                empieza con buenas preguntas.
              </h2>
              <p>
                El espacio del asistente está preparado. La conexión con IA aún
                no está activada; aquí puedes preparar una ficha para la
                revisión del mecánico.
              </p>
              <label>
                Síntomas observados
                <textarea
                  placeholder="Por ejemplo: vibración al frenar, desde cuándo ocurre y en qué condiciones."
                  rows={4}
                  maxLength={1000}
                  value={data.assistantDraft}
                  onChange={(e) =>
                    setData((s) => ({ ...s, assistantDraft: e.target.value }))
                  }
                />
              </label>
              <p className="tiny">
                {storageError
                  ? "No se pudo guardar el borrador. Exporta una copia antes de cerrar."
                  : "Borrador guardado en este navegador. Se copiará a las observaciones al abrir una orden desde aquí."}
              </p>
              <div className="notice">
                <AlertCircle size={18} />
                Pendiente: conectar el proveedor de IA y validar las respuestas
                con el técnico. No se emiten diagnósticos automáticos.
              </div>
              <button className="secondary" onClick={() => open("orden")}>
                Abrir orden de revisión <ArrowRight size={16} />
              </button>
            </section>
          )}
          {page === "ajustes" && (
            <section className="panel settings">
              <h2>Un proyecto nuevo, independiente.</h2>
              <p>
                Esta aplicación guarda únicamente datos de demostración en tu
                navegador.
              </p>
              <dl>
                <div>
                  <dt>Carpeta del proyecto</dt>
                  <dd>Taller_Express</dd>
                </div>
                <div>
                  <dt>Entorno</dt>
                  <dd>Demo local</dd>
                </div>
                <div>
                  <dt>Base de datos D1 / Drizzle</dt>
                  <dd>Pendiente de conectar</dd>
                </div>
                <div>
                  <dt>Supabase Auth y roles</dt>
                  <dd>Pendiente de conectar</dd>
                </div>
                <div>
                  <dt>Resend / Mercado Pago</dt>
                  <dd>Desactivados</dd>
                </div>
                <div>
                  <dt>IA</dt>
                  <dd>Pendiente de conectar</dd>
                </div>
              </dl>
              <button className="secondary" onClick={exportData}>
                <Download size={16} /> Exportar datos de demostración
              </button>
            </section>
          )}
          <footer className="page-footer">
            <span>
              TALLER EXPRESS <b>2.0</b>
            </span>
            <span>Nueva experiencia · Deportivo Premium</span>
            <span>Demostración local</span>
          </footer>
        </main>
      </div>
      <dialog
        ref={dialog}
        onCancel={() => setModal("")}
        onClose={() => setModal("")}
        aria-labelledby="dialog-title"
      >
        <form onSubmit={submit}>
          <div className="modal-heading">
            <div>
              <span className="section-kicker">DEMOSTRACIÓN LOCAL</span>
              <h2 id="dialog-title">
                {
                  (
                    {
                      orden: "Nueva orden",
                      vehiculo: "Registrar vehículo",
                      cita: "Agendar cita",
                      movimiento: "Registrar movimiento",
                      cotizacion: "Nueva cotización",
                    } as Record<string, string>
                  )[modal]
                }
              </h2>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Cerrar formulario"
              onClick={() => setModal("")}
            >
              <X />
            </button>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {modal === "vehiculo" && (
            <>
              <label>
                Marca y modelo
                <input name="name" required maxLength={80} />
              </label>
              <label>
                Propietario de ejemplo
                <input name="owner" required maxLength={80} />
              </label>
              <div className="form-grid">
                <label>
                  Placa
                  <input name="plate" required maxLength={12} />
                </label>
                <label>
                  Kilometraje
                  <input
                    name="km"
                    type="number"
                    min="0"
                    max="9999999"
                    step="1"
                    required
                  />
                </label>
              </div>
              <label>
                Color
                <input name="color" required maxLength={30} />
              </label>
            </>
          )}
          {modal === "orden" && (
            <>
              <VehicleSelect />
              <label>
                Servicio solicitado
                <input name="service" required maxLength={120} />
              </label>
              <label>
                Responsable
                <select name="mechanic">
                  <option>Equipo A</option>
                  <option>Equipo B</option>
                  <option>Sin asignar</option>
                </select>
              </label>
              <label>
                Observaciones
                <textarea
                  name="notes"
                  rows={3}
                  maxLength={1000}
                  defaultValue={page === "asistente" ? data.assistantDraft : ""}
                />
              </label>
            </>
          )}
          {modal === "cita" && (
            <>
              <VehicleSelect />
              <div className="form-grid">
                <label>
                  Fecha
                  <input
                    name="date"
                    type="date"
                    required
                    min={today()}
                    defaultValue={day < today() ? today() : day}
                  />
                </label>
                <label>
                  Hora
                  <input
                    name="time"
                    type="time"
                    min="09:00"
                    max="17:30"
                    step="1800"
                    required
                    defaultValue="09:00"
                  />
                </label>
              </div>
              <label>
                Bahía
                <select name="resource">
                  <option>Bahía 01</option>
                  <option>Bahía 02</option>
                </select>
              </label>
              <label>
                Motivo
                <input name="service" required maxLength={120} />
              </label>
              <p className="tiny">
                Cada cita reserva 30 minutos. No se permiten horarios
                superpuestos para la misma bahía o vehículo.
              </p>
            </>
          )}
          {modal === "movimiento" && (
            <>
              <div className="form-grid">
                <label>
                  Tipo
                  <select name="type">
                    <option>Ingreso</option>
                    <option>Gasto</option>
                  </select>
                </label>
                <label>
                  Fecha
                  <input
                    type="date"
                    name="date"
                    required
                    defaultValue={today()}
                  />
                </label>
              </div>
              <label>
                Concepto
                <input name="concept" maxLength={120} required />
              </label>
              <label>
                Importe en MXN
                <input
                  type="number"
                  name="amount"
                  min="0.01"
                  step="0.01"
                  required
                />
              </label>
            </>
          )}
          {modal === "cotizacion" && (
            <>
              <label>
                Orden
                <select name="order" required>
                  <option value="">Selecciona una orden</option>
                  {data.orders
                    .filter(
                      (o) =>
                        ["Recepción", "Diagnóstico", "Cotización"].includes(
                          o.stage,
                        ) &&
                        !data.quotes.some(
                          (q) => q.order === o.id && q.status !== "Rechazada",
                        ),
                    )
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.id} · {o.service}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Desglose / concepto
                <textarea name="concept" rows={3} required maxLength={1000} />
              </label>
              <label>
                Total en MXN
                <input
                  type="number"
                  name="amount"
                  min="0.01"
                  step="0.01"
                  required
                />
              </label>
            </>
          )}
          <div className="modal-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => setModal("")}
            >
              Cancelar
            </button>
            <button className="primary" type="submit">
              <Check size={17} /> Guardar en demo
            </button>
          </div>
        </form>
      </dialog>
      <div className="toast" role="status" aria-live="polite" hidden={!toast}>
        <CheckCircle2 size={18} />
        {toast}
      </div>
    </div>
  );
}
function Metric({
  title,
  value,
  sub,
}: {
  title: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="metric">
      <span>{title}</span>
      <strong>{value}</strong>
      <small>{sub}</small>
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>;
}
function SearchField({
  query,
  setQuery,
}: {
  query: string;
  setQuery: (s: string) => void;
}) {
  return (
    <label className="search">
      <Search size={17} />
      <input
        aria-label="Buscar en este módulo"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar en este módulo…"
      />
      {query && (
        <button aria-label="Limpiar búsqueda" onClick={() => setQuery("")}>
          <X size={15} />
        </button>
      )}
    </label>
  );
}
function shiftDay(day: string, offset: number) {
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
createRoot(document.getElementById("root")!).render(<App />);
