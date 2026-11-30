import { agendaKinds, seed, stages, validDate } from "./domain.mjs";
import { inventoryCatalog } from "./inventory-catalog.mjs";
import { invalidText, validateEmail, validatePlate } from "./validation.mjs";

const text = (x) => typeof x === "string" && x.trim().length > 0;
const count = (x) => Number.isSafeInteger(x) && x >= 0;
const record = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

/** Validates edited fields while keeping older, untouched records readable. */
export function validateOperationFields(next, previous) {
  const fields = {
    vehicles: {
      name: [80, "marca y modelo"],
      owner: [100, "propietario"],
      color: [30, "color"],
    },
    orders: {
      service: [120, "servicio"],
      mechanic: [100, "trabajador"],
      notes: [2000, "observaciones", true],
    },
    quotes: { concept: [180, "concepto", true] },
    appointments: { service: [120, "motivo de la cita"] },
    agendaEvents: { title: [100, "título"], notes: [500, "notas", true] },
    inventory: { name: [100, "refacción"], sku: [30, "SKU"] },
    ledger: { concept: [180, "concepto"] },
    notifications: { text: [240, "notificación"] },
  };
  for (const [list, rules] of Object.entries(fields)) {
    const before = new Map((previous[list] ?? []).map((row) => [row.id, row]));
    for (const row of next[list] ?? []) {
      const old = before.get(row.id);
      for (const [key, [max, label, multiline]] of Object.entries(rules)) {
        const value = row[key];
        if (old && value === old[key]) continue;
        if (
          typeof value !== "string" ||
          value.length > max ||
          invalidText.test(value.replace(/\r\n/g, "\n")) ||
          (!multiline && /[\n\r\t]/.test(value))
        )
          throw Error("Revisa el campo de " + label + ".");
      }
      if (
        list === "vehicles" &&
        !row.id.startsWith("cliente:") &&
        old?.plate !== row.plate
      )
        validatePlate(row.plate);
      if (
        list === "inventory" &&
        old?.sku !== row.sku &&
        !/^[A-Z0-9][A-Z0-9_.\/-]*$/i.test(row.sku)
      )
        throw Error(
          "El SKU admite letras, números, punto, guion, guion bajo y barra.",
        );
      if (
        list === "vehicles" &&
        old?.owner !== row.owner &&
        !/\p{L}/u.test(row.owner)
      )
        throw Error("Escribe un nombre válido para el propietario.");
    }
  }
  if (next.settings) {
    const { name, contact } = next.settings;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 80 ||
      invalidText.test(name) ||
      /[\r\n\t]/.test(name) ||
      typeof contact !== "string"
    )
      throw Error("Revisa los datos del taller.");
    if (contact.trim()) validateEmail({ email: contact });
  }
  if (
    next.assistantDraft !== previous.assistantDraft &&
    invalidText.test(next.assistantDraft ?? "")
  )
    throw Error("El borrador contiene caracteres no válidos.");
}

/** Validate persisted records before exposing them to rendering or calculations.
 * This function never writes: callers preserve the original if validation fails.
 * @returns {ReturnType<typeof seed>}
 */
export function parseStoredData(raw) {
  const data = JSON.parse(raw);
  if (!record(data) || data.version !== 1)
    throw Error("Versión local no compatible.");
  const schemas = {
    vehicles: (x) =>
      ["name", "plate", "owner", "color"].every((k) => text(x[k])) &&
      count(x.km),
    orders: (x) =>
      ["vehicle", "service", "mechanic"].every((k) => text(x[k])) &&
      stages.includes(x.stage) &&
      validDate(x.date) &&
      typeof x.notes === "string",
    quotes: (x) =>
      text(x.order) &&
      text(x.concept) &&
      Number.isSafeInteger(x.cents) &&
      x.cents > 0 &&
      ["Pendiente", "Autorizada", "Rechazada"].includes(x.status),
    appointments: (x) =>
      text(x.vehicle) &&
      text(x.service) &&
      validDate(x.date) &&
      typeof x.time === "string" &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time) &&
      ["Bahía 01", "Bahía 02"].includes(x.resource) &&
      ["Confirmada", "Cancelada"].includes(x.status),
    agendaEvents: (x) =>
      agendaKinds.includes(x.kind) &&
      validDate(x.date) &&
      text(x.title) &&
      typeof x.notes === "string" &&
      typeof x.time === "string" &&
      (x.kind === "Día ocupado"
        ? x.time === ""
        : x.time === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time)),
    inventory: (x) =>
      text(x.name) &&
      text(x.sku) &&
      count(x.stock) &&
      count(x.min) &&
      (x.catalogKey === undefined ||
        inventoryCatalog.some((item) => item.key === x.catalogKey)),
    ledger: (x) =>
      validDate(x.date) &&
      text(x.concept) &&
      ["Ingreso", "Gasto"].includes(x.type) &&
      Number.isSafeInteger(x.cents) &&
      x.cents > 0,
    notifications: (x) => text(x.text) && typeof x.read === "boolean",
  };
  if (data.agendaEvents === undefined) data.agendaEvents = [];
  for (const [key, check] of Object.entries(schemas)) {
    if (!Array.isArray(data[key])) throw Error("Datos locales incompletos.");
    const ids = new Set();
    for (const item of data[key]) {
      if (!record(item) || !text(item.id) || ids.has(item.id) || !check(item))
        throw Error(`Registro local inválido: ${key}.`);
      ids.add(item.id);
    }
  }
  const vehicles = new Set(data.vehicles.map((x) => x.id));
  const orders = new Set(data.orders.map((x) => x.id));
  if (
    data.orders.some((x) => !vehicles.has(x.vehicle)) ||
    data.appointments.some((x) => !vehicles.has(x.vehicle)) ||
    data.quotes.some((x) => !orders.has(x.order))
  )
    throw Error("Hay referencias locales incompletas.");
  if (
    data.assistantDraft !== undefined &&
    (typeof data.assistantDraft !== "string" ||
      data.assistantDraft.length > 1000)
  )
    throw Error("Borrador local inválido.");
  return { ...data, assistantDraft: data.assistantDraft ?? "" };
}
