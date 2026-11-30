export const stages = [
  "Recepción",
  "Diagnóstico",
  "Cotización",
  "Autorizado",
  "Reparación",
  "Control de calidad",
  "Listo",
  "Entregado",
];
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const agendaKinds = [
  "Día ocupado",
  "Entrega",
  "Fecha de corte",
  "Junta",
  "Otro",
];

/** @typedef {{id:string, kind:string, date:string, time:string, title:string, notes:string}} AgendaEvent */
/** @typedef {{id:string, name:string, sku:string, stock:number, min:number, catalogKey?:string}} InventoryItem */
export function seed() {
  const date = today();
  return {
    version: 1,
    assistantDraft: "",
    agendaEvents: /** @type {AgendaEvent[]} */ ([]),
    vehicles: [
      {
        id: "v1",
        name: "Coupé deportivo",
        plate: "DEMO-01",
        owner: "Andrea · ejemplo",
        km: 28450,
        color: "Grafito",
      },
      {
        id: "v2",
        name: "Sedán urbano",
        plate: "DEMO-02",
        owner: "Diego · ejemplo",
        km: 62400,
        color: "Blanco",
      },
      {
        id: "v3",
        name: "SUV familiar",
        plate: "DEMO-03",
        owner: "Mariana · ejemplo",
        km: 41200,
        color: "Plata",
      },
    ],
    orders: [
      {
        id: "OT-001",
        vehicle: "v1",
        service: "Servicio de frenos",
        stage: "Diagnóstico",
        mechanic: "Equipo A",
        date,
        notes: "Revisar desgaste de balatas y discos.",
      },
      {
        id: "OT-002",
        vehicle: "v2",
        service: "Afinación completa",
        stage: "Reparación",
        mechanic: "Equipo B",
        date,
        notes: "Autorización de ejemplo registrada.",
      },
      {
        id: "OT-003",
        vehicle: "v3",
        service: "Inspección preventiva",
        stage: "Listo",
        mechanic: "Equipo A",
        date,
        notes: "Inspección terminada. Pendiente de entrega.",
      },
    ],
    quotes: [
      {
        id: "COT-001",
        order: "OT-001",
        concept: "Balatas delanteras y mano de obra",
        cents: 245000,
        status: "Pendiente",
      },
      {
        id: "COT-002",
        order: "OT-002",
        concept: "Afinación y filtros",
        cents: 180000,
        status: "Autorizada",
      },
    ],
    appointments: [
      {
        id: "c1",
        vehicle: "v1",
        date,
        time: "09:00",
        resource: "Bahía 01",
        service: "Revisión de frenos",
        status: "Confirmada",
      },
      {
        id: "c2",
        vehicle: "v2",
        date,
        time: "11:00",
        resource: "Bahía 02",
        service: "Afinación",
        status: "Confirmada",
      },
      {
        id: "c3",
        vehicle: "v3",
        date,
        time: "16:00",
        resource: "Bahía 01",
        service: "Entrega de vehículo",
        status: "Confirmada",
      },
    ],
    inventory: /** @type {InventoryItem[]} */ ([
      { id: "p1", name: "Filtro de aceite", sku: "FIL-001", stock: 8, min: 3 },
      { id: "p2", name: "Juego de balatas", sku: "FRE-002", stock: 2, min: 4 },
      {
        id: "p3",
        name: "Aceite sintético · 1 L",
        sku: "LUB-003",
        stock: 18,
        min: 6,
      },
      { id: "p4", name: "Filtro de aire", sku: "FIL-004", stock: 3, min: 3 },
    ]),
    ledger: [
      {
        id: "m1",
        date,
        concept: "Servicio de ejemplo cobrado",
        type: "Ingreso",
        cents: 180000,
      },
      {
        id: "m2",
        date,
        concept: "Compra de refacciones de ejemplo",
        type: "Gasto",
        cents: 65000,
      },
    ],
    notifications: [
      {
        id: "n1",
        text: "OT-001: cotización pendiente de autorización.",
        read: false,
      },
      {
        id: "n2",
        text: "Juego de balatas por debajo del mínimo.",
        read: false,
      },
    ],
  };
}
export function money(cents) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(cents / 100);
}
export function amount(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(String(value)))
    throw Error("Escribe un importe positivo con máximo dos decimales.");
  const n = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(n) || n <= 0)
    throw Error("El importe debe ser mayor que cero.");
  return n;
}
export function totals(ledger) {
  const income = ledger
    .filter((x) => x.type === "Ingreso")
    .reduce((s, x) => s + x.cents, 0);
  const expense = ledger
    .filter((x) => x.type === "Gasto")
    .reduce((s, x) => s + x.cents, 0);
  return { income, expense, balance: income - expense };
}
export function reserve(existing, slot, agendaEvents = []) {
  if (
    !slot.vehicle ||
    !slot.date ||
    !slot.time ||
    !slot.resource ||
    typeof slot.service !== "string" ||
    !slot.service.trim()
  )
    throw Error("Completa los datos de la cita.");
  if (!validDate(slot.date)) throw Error("La fecha no es válida.");
  if (!["Bahía 01", "Bahía 02"].includes(slot.resource))
    throw Error("Selecciona una bahía disponible.");
  if (slot.date < today()) throw Error("Elige hoy o una fecha futura.");
  if (
    agendaEvents.some(
      (event) => event.kind === "Día ocupado" && event.date === slot.date,
    )
  )
    throw Error("El día está marcado como ocupado. Elige otra fecha.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time))
    throw Error("El horario no es válido.");
  const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const start = minutes(slot.time);
  if (start < 540 || start > 1050)
    throw Error("El taller recibe citas de 09:00 a 17:30.");
  if (
    existing.some(
      (x) =>
        x.status === "Confirmada" &&
        x.date === slot.date &&
        (x.resource === slot.resource || x.vehicle === slot.vehicle) &&
        Math.abs(minutes(x.time) - start) < 30,
    )
  )
    throw Error(
      "Ese vehículo o esa bahía ya tiene una cita en este horario. Elige otro espacio.",
    );
  return { ...slot, id: crypto.randomUUID(), status: "Confirmada" };
}
export function advance(order, quotes) {
  const i = stages.indexOf(order.stage);
  if (i < 0 || i === stages.length - 1)
    throw Error("La orden no puede avanzar.");
  if (
    order.stage === "Cotización" &&
    !quotes.some((q) => q.order === order.id && q.status === "Autorizada")
  )
    throw Error("Primero registra la autorización de la cotización.");
  return { ...order, stage: stages[i + 1] };
}
export function stockChange(item, delta) {
  if (
    !Number.isSafeInteger(item.stock) ||
    item.stock < 0 ||
    !Number.isSafeInteger(delta) ||
    !Number.isSafeInteger(item.stock + delta) ||
    item.stock + delta < 0
  )
    throw Error("No hay existencias suficientes.");
  return { ...item, stock: item.stock + delta };
}

export function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(`${value}T12:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}
