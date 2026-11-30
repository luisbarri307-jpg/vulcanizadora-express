import { parseStoredData, validateOperationFields } from "../src/storage.mjs";
import { reserve, stages } from "../src/domain.mjs";
import {
  normalizePlate,
  validateEmail,
  validatePlate,
} from "../src/validation.mjs";

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const customerVehicle = (id) => "cliente:" + id;

export async function workshopRecords(remote, token) {
  const [vehicles, people, requests, customers] = await Promise.all([
    remote(
      "/rest/v1/vehicles?select=id,customer_id,make,model,plate",
      "GET",
      undefined,
      token,
    ),
    remote(
      "/rest/v1/profiles?select=id,full_name,role",
      "GET",
      undefined,
      token,
    ),
    remote(
      "/rest/v1/service_requests?select=id,vehicle_id,customer_id,service,description,assigned_worker,has_photo,created_at&order=created_at.desc",
      "GET",
      undefined,
      token,
    ),
    remote("/rest/v1/rpc/service_customer_profiles", "POST", {}, token),
  ]);
  const profiles = new Map(people.map((person) => [person.id, person]));
  const customerProfiles = new Map(
    customers.map((person) => [person.id, person]),
  );
  return {
    vehicles: vehicles.map((v) => ({
      id: customerVehicle(v.id),
      name: v.make + " " + v.model,
      plate: v.plate,
      owner: profiles.get(v.customer_id)?.full_name || "Cliente",
      color: "Sin registro",
      km: 0,
    })),
    requests: requests.map((request) => ({
      ...request,
      customer: customerProfiles.get(request.customer_id),
      vehicle: customerVehicle(request.vehicle_id),
      mechanic:
        profiles.get(request.assigned_worker)?.full_name || "Sin asignar",
    })),
    workers: people.filter((p) => p.role === "trabajador"),
  };
}

export function validateOperations(input, records, current) {
  if (!input || !Array.isArray(input.vehicles))
    throw bad("Registro del taller no válido.");
  const vehicles = input.vehicles.filter(
    (v) => typeof v?.id !== "string" || !v.id.startsWith("cliente:"),
  );
  let data;
  try {
    data = parseStoredData(
      JSON.stringify({
        ...input,
        vehicles: [...vehicles, ...records.vehicles],
      }),
    );
  } catch (error) {
    throw bad(error.message);
  }
  try {
    validateOperationFields(
      { ...data, vehicles, settings: input.settings },
      current,
    );
  } catch (error) {
    throw bad(error.message);
  }
  const previousPlates = new Map(
    current.vehicles.map(({ id, plate }) => [id, plate]),
  );
  const plates = new Set([
    ...records.vehicles.map((v) => normalizePlate(v.plate)),
    ...vehicles
      .filter((v) => previousPlates.get(v.id) === v.plate)
      .map((v) => normalizePlate(v.plate)),
  ]);
  const validatedVehicles = vehicles.map((v) => {
    if (previousPlates.get(v.id) === v.plate) return v;
    const plate = validatePlate(v.plate);
    if (plates.has(plate)) throw bad("Esa placa ya está registrada.");
    plates.add(plate);
    return { ...v, plate };
  });
  const skus = new Set(
    data.inventory.map((item) => item.sku.trim().toUpperCase()),
  );
  if (skus.size !== data.inventory.length)
    throw bad("El SKU ya está registrado.");
  const submittedQuotes = new Map(
    data.quotes.map((quote) => [quote.id, quote]),
  );
  const existingQuoteIds = new Set(current.quotes.map((quote) => quote.id));
  for (const previous of current.quotes) {
    const quote = submittedQuotes.get(previous.id);
    if (
      !quote ||
      quote.order !== previous.order ||
      quote.cents !== previous.cents ||
      quote.concept !== previous.concept ||
      (previous.status !== "Pendiente" && quote.status !== previous.status)
    )
      throw bad(
        "Las cotizaciones guardadas conservan su importe, concepto y resolución.",
      );
  }
  if (
    data.quotes.some(
      (quote) =>
        !existingQuoteIds.has(quote.id) && quote.status !== "Pendiente",
    )
  )
    throw bad("Una cotización nueva debe quedar pendiente de autorización.");
  const activeQuoteOrders = new Set();
  for (const quote of data.quotes.filter((q) => q.status !== "Rechazada")) {
    if (activeQuoteOrders.has(quote.order))
      throw bad("La orden ya tiene una cotización vigente.");
    activeQuoteOrders.add(quote.order);
  }
  const sources = new Set();
  for (const order of data.orders) {
    if (
      stages.indexOf(order.stage) >= stages.indexOf("Autorizado") &&
      !data.quotes.some(
        (quote) => quote.order === order.id && quote.status === "Autorizada",
      )
    )
      throw bad(
        "Registra una cotización autorizada antes de continuar esa orden.",
      );
    if (order.sourceRequest === undefined) continue;
    const source = records.requests.find(
      (request) => request.id === order.sourceRequest,
    );
    const prior = current.orders.find((existing) => existing.id === order.id);
    if (
      sources.has(order.sourceRequest) ||
      (prior && prior.sourceRequest !== order.sourceRequest) ||
      (source
        ? source.vehicle !== order.vehicle
        : prior?.sourceRequest !== order.sourceRequest)
    )
      throw bad("La solicitud ya está vinculada o no corresponde al vehículo.");
    sources.add(order.sourceRequest);
  }
  const busyDates = data.agendaEvents
    .filter((event) => event.kind === "Día ocupado")
    .map((event) => event.date);
  if (new Set(busyDates).size !== busyDates.length)
    throw bad("Ese día ya está marcado como ocupado.");
  const confirmed = data.appointments.filter(
    (slot) => slot.status === "Confirmada",
  );
  for (const slot of confirmed) {
    const original = current.appointments.find((old) => old.id === slot.id);
    if (
      original &&
      ["status", "vehicle", "date", "time", "resource", "service"].every(
        (field) => original[field] === slot[field],
      )
    )
      continue;
    try {
      reserve(
        confirmed.filter((other) => other.id !== slot.id),
        slot,
        data.agendaEvents,
      );
    } catch (error) {
      throw bad(error.message);
    }
  }
  const config = input.settings;
  const settings = { name: "Taller Express", contact: "" };
  if (config !== undefined) {
    if (
      typeof config?.name !== "string" ||
      !config.name.trim() ||
      config.name.length > 80 ||
      typeof config.contact !== "string"
    )
      throw bad("Revisa los datos del taller.");
    settings.name = config.name.trim();
    settings.contact = config.contact.trim()
      ? validateEmail({ email: config.contact })
      : "";
  }
  return {
    version: 1,
    vehicles: validatedVehicles,
    orders: data.orders,
    quotes: data.quotes,
    appointments: data.appointments,
    agendaEvents: data.agendaEvents,
    inventory: data.inventory,
    ledger: data.ledger,
    notifications: data.notifications,
    assistantDraft: data.assistantDraft,
    settings,
  };
}
