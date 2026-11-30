import {
  ServiceCustomer,
  type ServiceCustomerProfile,
} from "./service-customer";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { LoadingSkeleton, useDebouncedSearch } from "./loading";
import { inFlightRequests } from "./in-flight.mjs";
import { WorkshopAssistant } from "./workshop-assistant";
import { answerWorkshop } from "./workshop-answers.mjs";
import { AgendaCalendar } from "./agenda-calendar";
import { PlateField } from "./plate-field";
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
  ChevronRight,
  Check,
  Download,
  Settings2,
  Wrench,
  Sparkles,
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
  agendaKinds,
} from "./domain.mjs";
import "./style.css";
import "./operation-workspace.css";
import "./interior-depth.css";
import { parseStoredData, validateOperationFields } from "./storage.mjs";
import { addEntryParents } from "./back-navigation.mjs";
import { normalizePlate, validatePlate } from "./validation.mjs";
import { inventoryCatalog } from "./inventory-catalog.mjs";
type DemoState = ReturnType<typeof seed>;
type Order = DemoState["orders"][number] & { sourceRequest?: string };
type State = Omit<DemoState, "orders"> & {
  orders: Order[];
  settings?: { name: string; contact: string };
};
type Operations = {
  data: State;
  revision: number;
  requests: {
    id: string;
    vehicle: string;
    service: string;
    description: string;
    mechanic: string;
    customer?: ServiceCustomerProfile;
    has_photo: boolean;
    created_at: string;
  }[];
  workers: { id: string; full_name: string }[];
};
const STORE = "taller-express-nuevo:demo:v1";
const serviceLink = (id: string) =>
  "/?" + new URLSearchParams({ servicio: id }) + "#mi-taller";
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
  { id: "ajustes", name: "Configuración", icon: Settings2 },
];
const operationsMenu = [
  menu[0],
  { id: "solicitudes", name: "Solicitudes", icon: FileCheck2 },
  ...[
    "ordenes",
    "agenda",
    "cotizaciones",
    "vehiculos",
    "inventario",
    "reportes",
    "notificaciones",
    "ajustes",
  ].map((id) => menu.find((entry) => entry.id === id)!),
  { id: "empezar", name: "Cómo empezar", icon: CheckCircle2 },
];
const operationDescriptions: Record<string, string> = {
  solicitudes:
    "Revisa lo que enviaron los clientes y convierte cada solicitud en una orden.",
  ordenes: "Consulta el estado de cada trabajo y quién lo tiene asignado.",
  agenda: "Selecciona un día para revisar citas, entregas y pendientes.",
  cotizaciones: "Prepara presupuestos y registra su autorización.",
  vehiculos: "Busca por modelo o placa y abre el historial de cada auto.",
  inventario: "Registra insumos y revisa qué necesitas reponer.",
  reportes: "Consulta los cobros y gastos registrados por mes.",
  notificaciones: "Revisa los cambios que requieren tu atención.",
  ajustes: "Edita el nombre y el correo de contacto del taller.",
  empezar: "Sigue los primeros pasos para organizar el trabajo del taller.",
};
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
const pendingOperations = inFlightRequests();
function operationRequest(input?: {
  revision: number;
  data: State;
}): Promise<Operations> {
  if (!input)
    return pendingOperations.get("operations", () => fetchOperations());
  return fetchOperations(input).finally(() => pendingOperations.clear());
}
async function fetchOperations(input?: {
  revision: number;
  data: State;
}): Promise<Operations> {
  const response = await fetch(
    "/api/operations",
    input
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }
      : {},
  );
  const payload = await response.json();
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Inicia sesión como administrador para abrir el centro de operación."
        : payload.error || "No se pudo conectar con el centro de operación.",
    );
  return payload;
}

function OperationsEntry() {
  const [remote, setRemote] = useState<Operations | null>(null);
  const [error, setError] = useState("");
  async function load() {
    setError("");
    try {
      setRemote(await operationRequest());
    } catch (failure) {
      setError((failure as Error).message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  return remote ? (
    <App operation={remote} />
  ) : (
    <main className="operation-entry panel">
      <h1>Centro de operación</h1>
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button className="secondary" onClick={load}>
            Reintentar
          </button>
          <a className="text-link" href="/#acceso/administrador">
            Acceso de administrador <ArrowUpRight size={16} />
          </a>
        </>
      ) : (
        <LoadingSkeleton label="Cargando el centro de operación" rows={5} />
      )}
    </main>
  );
}

function App({ operation }: { operation?: Operations }) {
  const live = Boolean(operation);
  const navigation = live ? operationsMenu : menu;
  const [remote, setRemote] = useState(operation);
  const [initial] = useState(() =>
    operation ? { data: operation.data, error: "" } : readData(),
  );
  const [data, setData] = useState<State>(initial.data);
  const [storageError, setStorageError] = useState(initial.error);
  const [page, setPage] = useState(() =>
    navigation.some((x) => x.id === location.hash.slice(1))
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
  const [quoteOrder, setQuoteOrder] = useState("");
  const debouncedQuery = useDebouncedSearch(query).toLocaleLowerCase("es");
  const [modal, setModal] = useState("");
  const [assistantOpen, setAssistantOpen] = useState(
    () => live && location.hash === "#asistente",
  );
  const [orderNotes, setOrderNotes] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [vehicleId, setVehicleId] = useState("v1");
  const [day, setDay] = useState(today());
  const [dayMenu, setDayMenu] = useState(false);
  const [bookingTime, setBookingTime] = useState("09:00");
  const [bookingBay, setBookingBay] = useState("Bahía 01");
  const [editingEvent, setEditingEvent] =
    useState<State["agendaEvents"][number]>();
  const [eventKind, setEventKind] = useState(agendaKinds[0]);
  const [product, setProduct] = useState<(typeof inventoryCatalog)[number]>();
  const [month, setMonth] = useState(today().slice(0, 7));
  const [orderFilter, setOrderFilter] = useState("Todas");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const reading = useRef(false);
  const writeVersion = useRef(0);
  const [orderVehicle, setOrderVehicle] = useState("");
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
      if (live && route === "asistente") {
        setAssistantOpen(true);
        history.replaceState(history.state, "", "#inicio");
      }
      setPage(navigation.some((x) => x.id === route) ? route : "inicio");
      setQuery("");
      setMobile(false);
    };
    if (live && location.hash === "#asistente") fn();
    addEventListener("hashchange", fn);
    return () => removeEventListener("hashchange", fn);
  }, [navigation, live]);
  useEffect(() => {
    if (live || initial.error) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(data));
      setStorageError("");
    } catch {
      setStorageError(
        "No fue posible guardar en este navegador. Exporta una copia antes de cerrar.",
      );
    }
  }, [data, initial.error, live]);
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
  const open = (kind: string, preferredVehicle = "") => {
    setError("");
    setOrderVehicle(preferredVehicle);
    setProduct(undefined);
    setOrderNotes("");
    setModal(kind);
  };
  const openEvent = (event?: State["agendaEvents"][number]) => {
    setEditingEvent(event);
    setEventKind(event?.kind ?? agendaKinds[0]);
    open("evento");
  };
  function openBooking(time = "09:00", bay = "Bahía 01") {
    setBookingTime(time);
    setBookingBay(bay);
    open("cita");
  }
  function openQuote(orderId = "") {
    setQuoteOrder(orderId);
    open("cotizacion");
  }
  const vehiclesById = useMemo(
    () => new Map(data.vehicles.map((v) => [v.id, v])),
    [data.vehicles],
  );
  const ordersById = useMemo(
    () => new Map(data.orders.map((order) => [order.id, order])),
    [data.orders],
  );
  const vehicle = (id: string) => vehiclesById.get(id);
  const photosByVehicle = new Map<string, Operations["requests"]>();
  const requestsByVehicle = new Map<string, Operations["requests"][number]>();
  for (const request of remote?.requests ?? []) {
    if (!requestsByVehicle.has(request.vehicle))
      requestsByVehicle.set(request.vehicle, request);
    if (!request.has_photo) continue;
    const photos = photosByVehicle.get(request.vehicle) ?? [];
    photos.push(request);
    photosByVehicle.set(request.vehicle, photos);
  }
  const quoteableOrders = data.orders.filter(
    (order) =>
      ["Recepción", "Diagnóstico", "Cotización"].includes(order.stage) &&
      !data.quotes.some(
        (quote) => quote.order === order.id && quote.status !== "Rechazada",
      ),
  );
  const selected = vehicle(vehicleId) || data.vehicles[0];
  const active = data.orders.filter((o) => o.stage !== "Entregado");
  const pending = data.quotes.filter((q) => q.status === "Pendiente");
  const low = data.inventory.filter((p) => p.stock < p.min);
  const agendaEvents = data.agendaEvents ?? [];
  const dayEvents = agendaEvents.filter((event) => event.date === day);
  const busyDay = dayEvents.some((event) => event.kind === "Día ocupado");
  const nextEvents = agendaEvents
    .filter((event) => event.date >= today())
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time),
    );
  const currentDay = today();
  const todayAppointments = data.appointments
    .filter((slot) => slot.date === currentDay && slot.status === "Confirmada")
    .sort((a, b) => a.time.localeCompare(b.time));
  const unread = data.notifications.filter((n) => !n.read).length;
  const orderByRequest = new Map(
    data.orders
      .filter((order) => order.sourceRequest)
      .map((order) => [order.sourceRequest, order]),
  );
  const awaitingOrder =
    remote?.requests.filter((request) => !orderByRequest.has(request.id))
      .length || 0;
  const periodLedger = data.ledger.filter((x) => x.date.startsWith(month));
  const balance = totals(periodLedger);
  async function saveChanges(next: State) {
    parseStoredData(JSON.stringify(next));
    validateOperationFields(next, data);
    if (remote) {
      writeVersion.current++;
      const updated = await operationRequest({
        revision: remote.revision,
        data: next,
      });
      setRemote(updated);
      setData(updated.data);
    } else {
      setData(next);
    }
  }
  async function reloadOperations(quiet = false) {
    if (busy.current || reading.current) return;
    const version = writeVersion.current;
    reading.current = true;
    if (!quiet) setSaving(true);
    try {
      const updated = await operationRequest();
      if (busy.current || writeVersion.current !== version) return;
      setRemote(updated);
      setData(updated.data);
      if (!quiet) setStorageError("");
    } catch (failure) {
      if (!quiet) setStorageError((failure as Error).message);
    } finally {
      reading.current = false;
      if (!quiet) setSaving(false);
    }
  }
  useEffect(() => {
    if (!live || modal) return;
    const refreshVisible = () => {
      if (document.visibilityState === "visible") reloadOperations(true);
    };
    if (assistantOpen || page === "agenda") refreshVisible();
    const timer = window.setInterval(
      refreshVisible,
      assistantOpen || page === "agenda" ? 10000 : 30000,
    );
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [live, page, modal, assistantOpen]);
  const commit = async (fn: (s: State) => State, message: string) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await saveChanges(fn(data));
      setStorageError("");
      setToast(message);
    } catch (e) {
      setStorageError((e as Error).message);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const search = (text: string) =>
    text.toLocaleLowerCase("es").includes(debouncedQuery);
  const visibleRequests =
    remote?.requests.filter((r) => {
      const car = vehicle(r.vehicle);
      return search(
        [
          r.service,
          r.description,
          r.mechanic,
          car?.name,
          car?.plate,
          car?.owner,
        ].join(" "),
      );
    }) || [];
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
    a.download = `Taller_Express-${live ? "operacion" : "demo"}-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setToast("Copia exportada.");
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError("");
    const form = new FormData(e.currentTarget);
    const v = (key: string) => String(form.get(key) || "").trim();
    const wholeNumber = (key: string, label: string) => {
      const value = v(key);
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
        throw Error("Escribe un número entero válido para " + label + ".");
      return Number(value);
    };
    const id = crypto.randomUUID();
    try {
      const required: Record<string, string[]> = {
        vehiculo: ["name", "owner", "plate", "color", "km"],
        orden: ["vehicle", "service"],
        cita: ["vehicle", "date", "time", "resource", "service"],
        movimiento: ["date", "concept", "type", "amount"],
        cotizacion: ["order", "concept", "amount"],
        refaccion: ["name", "sku", "stock", "min"],
        evento: ["date", "title"],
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
        const plate = validatePlate(v("plate"));
        if (
          data.vehicles.some(
            (x) => normalizePlate(x.plate) === plate,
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
              plate,
              km: wholeNumber("km", "el kilometraje"),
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
      if (modal === "refaccion") {
        const sku = v("sku").toUpperCase();
        if (data.inventory.some((p) => p.sku.toUpperCase() === sku))
          throw Error("El SKU ya está registrado.");
        next = {
          ...data,
          inventory: [
            ...data.inventory,
            {
              id,
              name: v("name"),
              sku,
              stock: wholeNumber("stock", "las existencias"),
              min: wholeNumber("min", "la existencia mínima"),
              catalogKey: product?.key,
            },
          ],
        };
      }
      if (modal === "evento") {
        const event = {
          id: editingEvent?.id ?? id,
          kind: eventKind,
          date: v("date"),
          time: eventKind === "Día ocupado" ? "" : v("time"),
          title: v("title"),
          notes: v("notes"),
        };
        if (
          event.kind === "Día ocupado" &&
          agendaEvents.some(
            (other) =>
              other.id !== event.id &&
              other.kind === event.kind &&
              other.date === event.date,
          )
        )
          throw Error("Ese día ya está marcado como ocupado.");
        next = {
          ...data,
          agendaEvents: [
            ...agendaEvents.filter((other) => other.id !== event.id),
            event,
          ],
        };
      }
      if (modal === "cita") {
        const slot = reserve(
          data.appointments,
          {
            vehicle: v("vehicle"),
            date: v("date"),
            time: v("time"),
            resource: v("resource"),
            service: v("service"),
          },
          agendaEvents,
        );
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
      await saveChanges(next);
      if (modal === "evento" || modal === "cita") setDay(v("date"));
      setModal("");
      setToast(
        modal === "cita"
          ? "Cita confirmada."
          : live ? "Guardado en el taller." : "Guardado en esta demostración.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  function importRequest(request: Operations["requests"][number]) {
    commit((s) => {
      if (s.orders.some((order) => order.sourceRequest === request.id))
        throw Error("La solicitud ya tiene una orden.");
      const id = `OT-${String(s.orders.length + 1).padStart(3, "0")}`;
      const order = {
        id,
        vehicle: request.vehicle,
        sourceRequest: request.id,
        service: request.service,
        stage: "Recepción",
        mechanic: request.mechanic,
        date: today(),
        notes: request.description,
      };
      return {
        ...s,
        orders: [order, ...s.orders],
        notifications: notify(s, id + ": orden creada desde una solicitud."),
      };
    }, "Orden creada a partir de la solicitud.");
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
          `${q.order}: cotización ${status.toLowerCase()}.`,
        ),
      };
    }, `Cotización ${status.toLowerCase()}.`);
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
  const vehicleSelect = (
    <label>
      Vehículo
      <select
        name="vehicle"
        defaultValue={orderVehicle || selected?.id}
        required
      >
        {data.vehicles.map((v) => (
          <option value={v.id} key={v.id}>
            {v.name} · {v.plate}
          </option>
        ))}
      </select>
    </label>
  );
  const title =
    navigation.find((x) => x.id === page)?.name || "Centro de control";
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  return (
    <div className="app-shell" data-operation={live ? "live" : undefined} data-section={page}>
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
          Gestión automotriz {live && <span>Admin</span>}
        </div>
        <button
          className="close-menu icon-button"
          ref={closeMenu}
          aria-label="Cerrar menú"
          onClick={() => setMobile(false)}
        >
          <X />
        </button>
        <nav id="operations-navigation" aria-label="Navegación principal">
          {navigation.map((m, i) => (
            <React.Fragment key={m.id}>
              {i === 1 && (
                <div className="nav-label">
                  {live ? "Trabajo diario" : "Operación"}
                </div>
              )}
              {live && m.id === "vehiculos" && (
                <div className="nav-label">Recursos del taller</div>
              )}
              {(m.id === "asistente" ||
                (live && m.id === "notificaciones")) && (
                <div className="nav-label">Administración y ayuda</div>
              )}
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
                {m.id === "solicitudes" && awaitingOrder > 0 && (
                  <b
                    className="nav-count"
                    aria-label={awaitingOrder + " sin orden"}
                  >
                    {awaitingOrder}
                  </b>
                )}
              </a>
            </React.Fragment>
          ))}
          {live && (
            <a href="/#mi-taller">
              <ArrowUpRight size={18} />
              <span>Clientes, equipo y mensajes</span>
            </a>
          )}
        </nav>
        <div className="sidebar-foot">
          <span className="avatar">TE</span>
          <div>
            <strong>
              {live
                ? data.settings?.name || "Taller Express"
                : "Espacio de demostración"}
            </strong>
            <small>
              {live ? "Administración" : "Datos solo en este navegador"}
            </small>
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
              aria-label="Abrir secciones"
              aria-expanded={mobile}
              aria-controls="operations-navigation"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            {page !== "inicio" && (
              <>
                <a className="operation-breadcrumb-home" href="#inicio">
                  Centro de control
                </a>
                <span className="slash" aria-hidden="true">
                  /
                </span>
              </>
            )}
            <strong>{title}</strong>
          </div>
          <div className="top-tools">
            {live ? (
              <button
                className="secondary"
                onClick={() => reloadOperations()}
                disabled={saving}
              >
                Actualizar
              </button>
            ) : (
              <span className="demo-dot">Demo independiente</span>
            )}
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
              {live ? (
                <button onClick={() => reloadOperations()} disabled={saving}>
                  Actualizar datos
                </button>
              ) : (
                <button onClick={exportData}>Exportar copia</button>
              )}
            </div>
          )}
          <div className={page === "agenda" ? "page-heading booking-heading" : "page-heading"}>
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
                    : live
                      ? (operationDescriptions[page] ??
                        "Administración de " +
                          (data.settings?.name || "Taller Express"))
                      : "Espacio de demostración · sin conexión a datos de clientes reales."}
              </p>
            </div>
            {["inicio", "ordenes"].includes(page) ? (
              <button
                className="primary"
                disabled={!data.vehicles.length}
                onClick={() => open("orden")}
              >
                <Plus size={18} /> Nueva orden
              </button>
            ) : page === "vehiculos" ? (
              <button className="primary" onClick={() => open("vehiculo")}>
                <Plus size={18} /> Registrar vehículo
              </button>
            ) : page === "agenda" ? (
              <button
                className="primary"
                disabled={busyDay || day < currentDay || !data.vehicles.length}
                onClick={() => openBooking()}
              >
                <Plus size={18} /> Agendar cita
              </button>
            ) : page === "cotizaciones" ? (
              <button
                className="primary"
                disabled={!quoteableOrders.length}
                onClick={() => openQuote()}
              >
                <Plus size={18} /> Nueva cotización
              </button>
            ) : page === "reportes" ? (
              <button className="primary" onClick={() => open("movimiento")}>
                <Plus size={18} /> Registrar movimiento
              </button>
            ) : page === "inventario" && live ? (
              <button className="primary" onClick={() => open("refaccion")}>
                <Plus size={18} /> Agregar refacción
              </button>
            ) : null}
          </div>
          {page === "empezar" && live && (
            <ol className="operation-guide">
              {[
                [
                  "Revisa tu primera solicitud",
                  "En Solicitudes puedes revisar el vehículo, el motivo y la foto que envió el cliente. Crea una orden cuando el trabajo esté confirmado.",
                  "solicitudes",
                ],
                [
                  "Coordina el trabajo",
                  "Abre la orden para seguir su etapa. Registra la cotización y su autorización antes de avanzar a reparación.",
                  "ordenes",
                ],
                [
                  "Organiza las fechas del taller",
                  "Agenda citas por bahía y agrega entregas, cortes y juntas. Marca un día como ocupado cuando ya no tengas capacidad.",
                  "agenda",
                ],
                [
                  "Registra tus insumos",
                  "Usa el catálogo como punto de partida e indica cuántas unidades tienes y cuándo necesitas reponerlas.",
                  "inventario",
                ],
              ].map(([label, description, route]) => (
                <li className="panel" key={route}>
                  <h2>{label}</h2>
                  <p>{description}</p>
                  <a className="text-link" href={"#" + route}>
                    Abrir{" "}
                    {navigation
                      .find((entry) => entry.id === route)
                      ?.name.toLowerCase()}{" "}
                    <ArrowRight size={16} />
                  </a>
                </li>
              ))}
            </ol>
          )}
          {page === "inicio" && live && (
            <div className="operation-overview">
              <section aria-labelledby="workshop-summary">
                <div className="operation-heading">
                  <div>
                    <h2 id="workshop-summary">Resumen del taller</h2>
                    <p>{currentDay.split("-").reverse().join("/")}</p>
                  </div>
                  <a className="secondary" href="#empezar">
                    Cómo empezar <ArrowRight size={16} />
                  </a>
                </div>
                <div className="operation-metrics">
                  {[
                    ["Solicitudes sin orden", awaitingOrder, "solicitudes"],
                    ["Órdenes activas", active.length, "ordenes"],
                    ["Cotizaciones pendientes", pending.length, "cotizaciones"],
                    [
                      "Citas confirmadas hoy",
                      todayAppointments.length,
                      "agenda",
                    ],
                    ["Refacciones por reponer", low.length, "inventario"],
                    [
                      "Vehículos registrados",
                      data.vehicles.length,
                      "vehiculos",
                    ],
                    [
                      "Listos para entrega",
                      active.filter((order) => order.stage === "Listo").length,
                      "ordenes",
                    ],
                    [
                      "Ingresos registrados este mes",
                      money(
                        totals(
                          data.ledger.filter((entry) =>
                            entry.date.startsWith(currentDay.slice(0, 7)),
                          ),
                        ).income,
                      ),
                      "reportes",
                    ],
                  ].map(([label, value, route]) => (
                    <a
                      className="panel operation-metric"
                      href={"#" + route}
                      key={label}
                    >
                      <span>{label}</span>
                      <strong>{value}</strong>
                      <ArrowUpRight size={17} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </section>
              <div className="schedule-grid operation-details">
                <section className="panel schedule">
                  <div className="panel-heading">
                    <h2>Órdenes en curso</h2>
                    <a className="text-link" href="#ordenes">
                      Ver todas
                    </a>
                  </div>
                  <OrderRows orders={active.slice(0, 5)} />
                </section>
                <section className="panel schedule">
                  <div className="panel-heading">
                    <h2>Agenda de hoy</h2>
                    <a
                      className="text-link"
                      href="#agenda"
                      onClick={() => setDay(currentDay)}
                    >
                      Abrir agenda
                    </a>
                  </div>
                  {!todayAppointments.length &&
                    !agendaEvents.some(
                      (event) => event.date === currentDay,
                    ) && (
                      <Empty text="Hoy no hay citas ni eventos registrados." />
                    )}
                  {todayAppointments.slice(0, 4).map((slot) => (
                    <div className="schedule-slot" key={slot.id}>
                      <time>{slot.time}</time>
                      <div>
                        <strong>{slot.service}</strong>
                        <span>
                          {vehicle(slot.vehicle)?.name} · {slot.resource}
                        </span>
                      </div>
                    </div>
                  ))}
                  {nextEvents
                    .filter((event) => event.date === currentDay)
                    .slice(0, 4)
                    .map((event) => (
                      <div className="operation-event" key={event.id}>
                        <div className="operation-event-copy">
                          <span className="operation-event-kind">
                            {event.kind}
                          </span>
                          <strong>{event.title}</strong>
                        </div>
                        <small>{event.time || "Todo el día"}</small>
                      </div>
                    ))}
                </section>
              </div>
            </div>
          )}
          {page === "inicio" && !live && (
            <>
              <div className="overview-grid">
                <section className="garage panel">
                  <div className="panel-heading">
                    <div>
                      <span className="section-kicker">BAHÍA DIGITAL</span>
                      <h2>El detalle hace la diferencia.</h2>
                    </div>
                    <span className="tag-outline">Vista previa</span>
                  </div>
                  <img
                    className="garage-preview"
                    src="/photos/deportivo-exterior.webp"
                    alt="Fotograf?a de un deportivo frente a un garaje"
                  />
                  <div className="garage-bottom">
                    <div>
                      <span className="live-mark" />
                      <strong>Estudio del vehículo</strong>
                      <small>
                        Disponible al iniciar sesión en Taller Express
                      </small>
                    </div>
                    <a href="/#mi-taller" className="text-link">
                      Ir al visor 3D <ArrowUpRight size={18} />
                    </a>
                  </div>
                </section>
                <section className="attention panel">
                  <div className="panel-heading">
                    <h2>Próximo paso</h2>
                    <span className="tiny">
                      {live ? "Operación del taller" : "Operación demo"}
                    </span>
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
                aria-label="Resumen del taller"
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
                  sub={
                    live ? "Expedientes registrados" : "Expedientes de ejemplo"
                  }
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
          {page === "solicitudes" && remote && (
            <>
              <div className="toolbar">
                <SearchField query={query} setQuery={setQuery} />
              </div>
              <section className="panel operation-requests">
                {visibleRequests.map((r) => {
                  const car = vehicle(r.vehicle);
                  const order = orderByRequest.get(r.id);
                  return (
                    <article className="operation-request" key={r.id}>
                      <div>
                        <ServiceCustomer
                          person={r.customer}
                          fallback={car?.owner}
                          serviceId={r.id}
                          channel="administrador"
                        />
                        <p className="tiny">
                          {new Date(r.created_at).toLocaleDateString("es-MX")}
                        </p>
                        <h2>{r.service}</h2>
                        <p>
                          {car?.name} · {car?.plate}
                        </p>
                        <p>
                          {r.mechanic}
                          {r.has_photo ? " ? Con foto" : ""}
                        </p>
                        <p>{r.description}</p>
                        <a className="text-link" href={serviceLink(r.id)}>
                          Ver solicitud <ArrowUpRight size={15} />
                        </a>
                      </div>
                      {order ? (
                        <span className="status">Orden {order.id}</span>
                      ) : (
                        <button
                          className="secondary"
                          disabled={saving}
                          onClick={() => importRequest(r)}
                        >
                          Crear orden
                        </button>
                      )}
                    </article>
                  );
                })}
                {!visibleRequests.length && (
                  <Empty
                    text={
                      remote.requests.length
                        ? "No hay coincidencias para esa b?squeda."
                        : "A?n no hay solicitudes de clientes."
                    }
                  />
                )}
              </section>
            </>
          )}
          {page === "ordenes" && (
            <>
              {live && (
                <button className="secondary" onClick={() => go("solicitudes")}>
                  Ver solicitudes de clientes <ArrowRight size={16} />
                </button>
              )}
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
                  .map((o) => {
                    const customerRequest =
                      (o.sourceRequest
                        ? remote?.requests.find((r) => r.id === o.sourceRequest)
                        : undefined) ?? requestsByVehicle.get(o.vehicle);
                    const evidence = photosByVehicle.get(o.vehicle)?.[0];
                    return (
                      <article className="work-card panel" key={o.id}>
                        {live && (
                          <ServiceCustomer
                            person={customerRequest?.customer}
                            fallback={vehicle(o.vehicle)?.owner}
                            serviceId={customerRequest?.id ?? ""}
                            channel="administrador"
                          />
                        )}
                        {evidence && (
                          <VehicleEvidence
                            id={evidence.id}
                            name={vehicle(o.vehicle)?.name}
                          />
                        )}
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
                        <p className="notes">
                          {o.notes || "Sin observaciones."}
                        </p>
                        {o.sourceRequest && (
                          <a
                            className="text-link"
                            href={serviceLink(o.sourceRequest)}
                          >
                            Solicitud y foto del cliente{" "}
                            <ArrowUpRight size={15} />
                          </a>
                        )}
                        {quoteableOrders.some((order) => order.id === o.id) && (
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => openQuote(o.id)}
                          >
                            Nueva cotización <ArrowRight size={15} />
                          </button>
                        )}
                        <button
                          disabled={saving || o.stage === "Entregado"}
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
                    );
                  })}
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
                        {photosByVehicle.get(v.id)?.[0] ? (
                          <img
                            className="vehicle-list-photo"
                            src={
                              "/api/photo?id=" +
                              photosByVehicle.get(v.id)![0].id
                            }
                            alt=""
                            loading="lazy"
                          />
                        ) : (
                          <CarFront size={28} />
                        )}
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
                        <dd>
                          {selected.id.startsWith("cliente:")
                            ? "Sin registro"
                            : selected.km.toLocaleString("es-MX") + " km"}
                        </dd>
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
                    <h3>Fotos del vehículo</h3>
                    {photosByVehicle.get(selected.id)?.length ? (
                      <div className="vehicle-evidence-grid">
                        {photosByVehicle.get(selected.id)?.map((request) => (
                          <VehicleEvidence
                            key={request.id}
                            id={request.id}
                            name={selected.name}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="tiny">
                        Aún no hay fotos aprobadas para este vehículo.
                      </p>
                    )}
                    <h3>Historial de servicio</h3>
                    <OrderRows
                      orders={data.orders.filter(
                        (o) => o.vehicle === selected.id,
                      )}
                    />
                    {remote?.requests
                      .filter((r) => r.vehicle === selected.id)
                      .map((r) => (
                        <article key={r.id} className="operation-request">
                          <div>
                            <ServiceCustomer
                              person={r.customer}
                              fallback={selected.owner}
                              serviceId={r.id}
                              channel="administrador"
                            />
                            <a className="text-link" href={serviceLink(r.id)}>
                              {r.service} <ArrowUpRight size={15} />
                            </a>
                          </div>
                        </article>
                      ))}
                    <button
                      className="secondary"
                      onClick={() => open("orden", selected.id)}
                    >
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
                {live
                  ? "Crea presupuestos en MXN y registra la decisión del cliente cuando te confirme."
                  : "Demostración de creación y autorización de cotizaciones."}
              </div>
              {!data.quotes.length && (
                <section className="panel quote-card">
                  <h2>Aún no hay cotizaciones</h2>
                  <p>
                    {quoteableOrders.length
                      ? "Elige una orden de trabajo para crear el primer presupuesto."
                      : "Crea una orden de trabajo para preparar un presupuesto."}
                  </p>
                  <button
                    className="secondary"
                    onClick={() =>
                      quoteableOrders.length ? openQuote() : go("ordenes")
                    }
                  >
                    {quoteableOrders.length
                      ? "Crear primera cotización"
                      : "Ir a órdenes de trabajo"}{" "}
                    <ArrowRight size={16} />
                  </button>
                </section>
              )}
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
                      {vehicle(ordersById.get(q.order)?.vehicle || "")?.name}
                    </h2>
                    <p>{q.concept}</p>
                    <div className="quote-price">
                      {money(q.cents)} <small>MXN</small>
                    </div>
                    {q.status === "Pendiente" ? (
                      <div className="button-row">
                        <button
                          className="secondary"
                          disabled={saving}
                          onClick={() => approve(q.id, "Rechazada")}
                        >
                          Rechazar
                        </button>
                        <button
                          className="primary"
                          disabled={saving}
                          onClick={() => approve(q.id, "Autorizada")}
                        >
                          <Check size={17} />{" "}
                          {live ? "Registrar autorización" : "Autorizar demo"}
                        </button>
                      </div>
                    ) : (
                      <p className="tiny">
                        {live
                          ? "Resolución registrada en el taller."
                          : "Resolución registrada en esta demostración."}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
          {page === "agenda" && (
            <>
              <AgendaCalendar
                day={day}
                today={currentDay}
                appointments={data.appointments}
                events={agendaEvents}
                vehicles={data.vehicles}
                onBook={openBooking}
                onViewBooking={setDay}
                onDay={(date) => {
                  setDay(date);
                  setDayMenu(true);
                }}
              />
              {dayMenu && (
                <section
                  className="panel calendar-day-menu"
                  aria-label="Acciones del día"
                >
                  <div>
                    <h2>{day.split("-").reverse().join("/")}</h2>
                    <small>
                      {busyDay
                        ? "Día ocupado"
                        : "Citas de 30 minutos · 09:00–18:00"}
                    </small>
                  </div>
                  <button
                    className="primary"
                    onClick={() => {
                      openEvent();
                      setEventKind("Otro");
                    }}
                  >
                    Escribir plan del día
                  </button>
                  <button
                    className="secondary"
                    disabled={
                      busyDay || day < currentDay || !data.vehicles.length
                    }
                    onClick={() => openBooking()}
                  >
                    Agendar cita
                  </button>
                  <button
                    className="secondary"
                    aria-label="Cerrar acciones del día"
                    onClick={() => setDayMenu(false)}
                  >
                    <X size={16} />
                  </button>
                </section>
              )}
              <section className="panel schedule operation-planner">
                <div className="panel-heading">
                  <div>
                    <h2>Plan del día</h2>
                    <p>
                      {busyDay
                        ? "Día ocupado · agenda cerrada para citas nuevas"
                        : "Agenda abierta"}
                    </p>
                  </div>
                  <button className="secondary" onClick={() => openEvent()}>
                    <Plus size={16} /> Agregar evento
                  </button>
                </div>
                {!dayEvents.length && (
                  <Empty text="Agrega una entrega, una junta, una fecha de corte o un día ocupado." />
                )}
                {[...dayEvents]
                  .sort((a, b) => a.time.localeCompare(b.time))
                  .map((event) => (
                    <div className="operation-event" key={event.id}>
                      <div className="operation-event-copy">
                        <span className="operation-event-kind">
                          {event.kind}
                        </span>
                        <strong>{event.title}</strong>
                        {event.notes && <p>{event.notes}</p>}
                        <small>{event.time || "Todo el día"}</small>
                      </div>
                      <button
                        className="secondary"
                        onClick={() => openEvent(event)}
                      >
                        Editar
                      </button>
                    </div>
                  ))}
              </section>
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
                                  "Cita cancelada.",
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
                      <Empty
                        text={
                          busyDay
                            ? "Sin citas. Día ocupado."
                            : "Sin citas registradas para esta bahía."
                        }
                      />
                    )}
                  </section>
                ))}
              </div>
              {!!nextEvents.filter((event) => event.date !== day).length && (
                <section className="panel schedule operation-planner">
                  <div className="panel-heading">
                    <h2>Próximas fechas</h2>
                  </div>
                  {nextEvents
                    .filter((event) => event.date !== day)
                    .slice(0, 8)
                    .map((event) => (
                      <div className="operation-event" key={event.id}>
                        <div className="operation-event-copy">
                          <span className="operation-event-kind">
                            {event.kind}
                          </span>
                          <strong>{event.title}</strong>
                        </div>
                        <button
                          className="secondary"
                          onClick={() => setDay(event.date)}
                        >
                          {event.date.split("-").reverse().join("/")}{" "}
                          <ArrowRight size={16} />
                        </button>
                      </div>
                    ))}
                </section>
              )}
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
                      {p.catalogKey ? (
                        <img
                          className="inventory-thumb"
                          src={`/photos/inventario/${p.catalogKey}.webp`}
                          alt=""
                          width="48"
                          height="48"
                          loading="lazy"
                        />
                      ) : (
                        <Package size={23} />
                      )}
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
                              "Consumo registrado.",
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
                              "Entrada registrada.",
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
                <Empty
                  text={
                    query
                      ? "No hay existencias registradas para esta búsqueda."
                      : "Todavía no hay insumos registrados. Agrega una refacción o elige una del catálogo."
                  }
                />
              )}
              {live && (
                <section
                  className="inventory-catalog"
                  aria-labelledby="inventory-catalog"
                >
                  <div className="operation-heading">
                    <div>
                      <h2 id="inventory-catalog">Insumos para el taller</h2>
                      <p>
                        Usa estas referencias para registrar tus propias
                        existencias.
                      </p>
                    </div>
                  </div>
                  <div className="inventory-catalog-grid">
                    {inventoryCatalog
                      .filter((item) => search(`${item.name} ${item.sku}`))
                      .map((item) => {
                        const registered = data.inventory.some(
                          (p) =>
                            p.catalogKey === item.key ||
                            p.sku.toUpperCase() === item.sku,
                        );
                        return (
                          <article
                            className="panel inventory-product"
                            key={item.key}
                          >
                            <img
                              src={`/photos/inventario/${item.key}.webp`}
                              alt={item.name}
                              width="520"
                              height="350"
                              loading="lazy"
                              decoding="async"
                            />
                            <div>
                              <h3>{item.name}</h3>
                              <p>{item.detail}</p>
                              <button
                                className="secondary"
                                disabled={registered}
                                onClick={() => {
                                  open("refaccion");
                                  setProduct(item);
                                }}
                              >
                                {registered
                                  ? "En inventario"
                                  : "Registrar insumo"}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                  </div>
                  {inventoryCatalog.some((item) =>
                    search(`${item.name} ${item.sku}`),
                  ) && (
                    <details className="inventory-credits">
                      <summary>Créditos de las fotos</summary>
                      <ul>
                        {inventoryCatalog.map((item) => (
                          <li key={item.key}>
                            <a
                              href={item.source}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {item.name}
                            </a>{" "}
                            ·{" "}
                            <a
                              href={item.license}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {item.credit}
                            </a>{" "}
                            · Redimensionada y convertida a WebP
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </section>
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
          {page === "asistente" && !live && (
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
                Prepara una ficha de observaciones para que el técnico sepa qué
                revisar y qué confirmar con el cliente.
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
                El borrador se copia a las observaciones al abrir una orden
                desde aquí.
              </p>
              <div className="notice">
                <AlertCircle size={18} /> La ficha sirve para recopilar
                observaciones. El técnico confirma el diagnóstico.
              </div>
              <button className="secondary" onClick={() => open("orden")}>
                Abrir orden de revisión <ArrowRight size={16} />
              </button>
            </section>
          )}
          {page === "ajustes" && live && (
            <section className="panel settings">
              <h2>Datos del taller</h2>
              <form
                className="operation-settings"
                onSubmit={(e) => {
                  e.preventDefault();
                  const values = new FormData(e.currentTarget);
                  commit(
                    (s) => ({
                      ...s,
                      settings: {
                        name: String(values.get("name") || "").trim(),
                        contact: String(values.get("contact") || "").trim(),
                      },
                    }),
                    "Configuración guardada.",
                  );
                }}
              >
                <label>
                  Nombre del taller
                  <input
                    name="name"
                    required
                    maxLength={80}
                    defaultValue={data.settings?.name ?? "Taller Express"}
                  />
                </label>
                <label>
                  Correo de contacto interno
                  <input
                    name="contact"
                    type="email"
                    maxLength={254}
                    defaultValue={data.settings?.contact ?? ""}
                  />
                </label>
                <button type="submit" className="primary" disabled={saving}>
                  <Check size={16} /> Guardar datos
                </button>
              </form>
              <button className="secondary" onClick={exportData}>
                <Download size={16} /> Exportar registros
              </button>
            </section>
          )}
          {page === "ajustes" && !live && (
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
            <span>{live ? "Centro de operación" : "Demostración local"}</span>
          </footer>
        </main>
      </div>
      {live && (
        <WorkshopAssistant
          open={assistantOpen}
          setOpen={setAssistantOpen}
          intro="Hola. Pregúntame por la agenda, las órdenes, las cotizaciones o el inventario. También puedo ayudarte a preparar una ficha de revisión."
          subtitle="Guía de operación y revisión"
          questions={[
            "¿Cuántas citas hay hoy?",
            "¿Qué insumos debo reponer?",
            "El auto vibra al frenar",
          ]}
          answer={(question, previous) =>
            answerWorkshop(
              question,
              {
                quotes: pending.length,
                appointments: todayAppointments.length,
                agenda: {
                  today: currentDay,
                  selected: day,
                  appointments: data.appointments,
                  events: agendaEvents,
                },
                lowStock: low.map((item) => item.name),
                requests: awaitingOrder,
                orders: active.length,
              },
              previous,
            )
          }
          go={(route) => {
            if (route === "personas" || route === "mensajes") {
              location.assign("/#mi-taller/" + route);
              return;
            }
            go(route);
          }}
          reviewActions={{
            draft: data.assistantDraft || "",
            saveDraft: (draft) =>
              commit(
                (state) => ({ ...state, assistantDraft: draft }),
                "Borrador guardado.",
              ),
            openOrder: (notes) => {
              setAssistantOpen(false);
              open("orden");
              setOrderNotes(notes);
            },
            saving,
          }}
        />
      )}
      <dialog
        ref={dialog}
        onCancel={() => setModal("")}
        onClose={() => setModal("")}
        aria-labelledby="dialog-title"
      >
        <form onSubmit={submit}>
          <div className="modal-heading">
            <div>
              <span className="section-kicker">
                {live ? "OPERACIÓN DEL TALLER" : "DEMOSTRACIÓN LOCAL"}
              </span>
              <h2 id="dialog-title">
                {
                  (
                    {
                      orden: "Nueva orden",
                      vehiculo: "Registrar vehículo",
                      cita: "Agendar cita",
                      movimiento: "Registrar movimiento",
                      cotizacion: "Nueva cotización",
                      refaccion: "Agregar refacción",
                      evento: editingEvent ? "Editar evento" : "Agregar evento",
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
                {live ? "Propietario" : "Propietario de ejemplo"}
                <input name="owner" required maxLength={80} />
              </label>
              <div className="form-grid">
                <PlateField />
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
              {vehicleSelect}
              <label>
                Servicio solicitado
                <input name="service" required maxLength={120} />
              </label>
              <label>
                Responsable
                <select name="mechanic">
                  <option>Sin asignar</option>
                  {remote ? (
                    remote.workers.map((person) => (
                      <option key={person.id}>{person.full_name}</option>
                    ))
                  ) : (
                    <>
                      <option>Equipo A</option>
                      <option>Equipo B</option>
                    </>
                  )}
                </select>
              </label>
              <label>
                Observaciones
                <textarea
                  name="notes"
                  rows={3}
                  maxLength={1000}
                  defaultValue={
                    page === "asistente" ? data.assistantDraft : orderNotes
                  }
                />
              </label>
            </>
          )}
          {modal === "evento" && (
            <>
              <label>
                Tipo de evento
                <select
                  name="kind"
                  value={eventKind}
                  onChange={(e) => setEventKind(e.target.value)}
                >
                  {agendaKinds.map((kind) => (
                    <option key={kind}>{kind}</option>
                  ))}
                </select>
              </label>
              <div className="form-grid">
                <label>
                  Fecha{" "}
                  <input
                    name="date"
                    type="date"
                    required
                    defaultValue={editingEvent?.date ?? day}
                  />
                </label>
                {eventKind !== "Día ocupado" && (
                  <label>
                    Hora (opcional){" "}
                    <input
                      name="time"
                      type="time"
                      defaultValue={editingEvent?.time}
                    />
                  </label>
                )}
              </div>
              {eventKind === "Día ocupado" && (
                <p className="tiny">
                  Se bloquean citas nuevas en las dos bahías. Las citas
                  confirmadas siguen en la agenda.
                </p>
              )}
              <label>
                Título{" "}
                <input
                  name="title"
                  required
                  maxLength={100}
                  defaultValue={editingEvent?.title}
                />
              </label>
              <label>
                Notas (opcional){" "}
                <textarea
                  name="notes"
                  rows={2}
                  maxLength={500}
                  defaultValue={editingEvent?.notes}
                />
              </label>
              {editingEvent && (
                <button
                  type="button"
                  className="secondary"
                  disabled={saving}
                  onClick={async () => {
                    if (!window.confirm("¿Quitar este evento de la agenda?"))
                      return;
                    if (busy.current) return;
                    busy.current = true;
                    setSaving(true);
                    setError("");
                    try {
                      await saveChanges({
                        ...data,
                        agendaEvents: agendaEvents.filter(
                          (event) => event.id !== editingEvent.id,
                        ),
                      });
                      setModal("");
                      setToast("Evento eliminado.");
                    } catch (error) {
                      setError((error as Error).message);
                    } finally {
                      busy.current = false;
                      setSaving(false);
                    }
                  }}
                >
                  Eliminar evento
                </button>
              )}
            </>
          )}
          {modal === "cita" && (
            <>
              {vehicleSelect}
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
                    defaultValue={bookingTime}
                  />
                </label>
              </div>
              <label>
                Bahía
                <select name="resource" defaultValue={bookingBay}>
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
                <select name="order" required defaultValue={quoteOrder}>
                  <option value="">Selecciona una orden</option>
                  {quoteableOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id} · {vehicle(o.vehicle)?.name} · {o.service}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Desglose / concepto
                <textarea
                  name="concept"
                  rows={3}
                  required
                  maxLength={live ? 180 : 1000}
                />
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
          {modal === "refaccion" && (
            <>
              <label>
                Refacción
                <input
                  name="name"
                  required
                  maxLength={100}
                  defaultValue={product?.name}
                />
              </label>
              <label>
                SKU
                <input
                  name="sku"
                  required
                  maxLength={30}
                  defaultValue={product?.sku}
                />
              </label>
              <div className="form-grid">
                <label>
                  Existencias
                  <input
                    name="stock"
                    type="number"
                    min="0"
                    step="1"
                    defaultValue="0"
                    required
                  />
                </label>
                <label>
                  Mínimo
                  <input
                    name="min"
                    type="number"
                    min="0"
                    step="1"
                    defaultValue={product?.min ?? 0}
                    required
                  />
                </label>
              </div>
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
            <button className="primary" type="submit" disabled={saving}>
              <Check size={17} />{" "}
              {saving
                ? "Guardando…"
                : live
                  ? "Guardar registro"
                  : "Guardar en demo"}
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
function VehicleEvidence({ id, name }: { id: string; name?: string }) {
  const url = "/api/photo?" + new URLSearchParams({ id });
  return (
    <a className="vehicle-evidence" href={url} target="_blank" rel="noreferrer">
      <img
        src={url}
        alt={name ? "Foto de " + name : "Foto del vehículo"}
        loading="lazy"
      />
    </a>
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
if (location.hash && location.hash !== "#inicio")
  addEntryParents([location.pathname + "#inicio"]);
createRoot(document.getElementById("root")!).render(
  location.pathname === "/operacion.html" ? <OperationsEntry /> : <App />,
);
