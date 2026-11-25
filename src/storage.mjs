import { seed, stages, validDate } from "./domain.mjs";

const text = (x) => typeof x === "string" && x.trim().length > 0;
const count = (x) => Number.isSafeInteger(x) && x >= 0;
const record = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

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
    inventory: (x) =>
      text(x.name) && text(x.sku) && count(x.stock) && count(x.min),
    ledger: (x) =>
      validDate(x.date) &&
      text(x.concept) &&
      ["Ingreso", "Gasto"].includes(x.type) &&
      Number.isSafeInteger(x.cents) &&
      x.cents > 0,
    notifications: (x) => text(x.text) && typeof x.read === "boolean",
  };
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
