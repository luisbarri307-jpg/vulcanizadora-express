import test from "node:test";
import assert from "node:assert/strict";
import { validateOperations } from "../lib/operations.mjs";
import { today } from "../src/domain.mjs";

const base = () => ({
  version: 1,
  assistantDraft: "",
  vehicles: [],
  orders: [],
  quotes: [],
  appointments: [],
  inventory: [],
  ledger: [],
  notifications: [],
});

test("operación conserva placas históricas y detecta duplicados en cualquier orden", () => {
  const previous = {
    ...base(),
    vehicles: [
      {
        id: "saved",
        name: "Auto",
        owner: "Cliente",
        plate: "123456",
        color: "Negro",
        km: 0,
      },
      {
        id: "valid",
        name: "Auto",
        owner: "Cliente",
        plate: "ABC123",
        color: "Negro",
        km: 0,
      },
    ],
  };
  const catalog = { vehicles: [] };
  assert.deepEqual(
    validateOperations(previous, catalog, previous).vehicles,
    previous.vehicles,
  );
  const added = { ...previous.vehicles[1], id: "new", plate: "abc-123" };
  assert.throws(
    () =>
      validateOperations(
        {
          ...previous,
          vehicles: [added, ...previous.vehicles],
        },
        catalog,
        previous,
      ),
    /placa ya está registrada/,
  );
  assert.equal(
    validateOperations(
      {
        ...previous,
        vehicles: [{ ...added, plate: "xy-456" }, ...previous.vehicles],
      },
      catalog,
      previous,
    ).vehicles[0].plate,
    "XY456",
  );
});

test("la agenda conserva eventos y bloquea citas nuevas en días ocupados", () => {
  const date = today();
  const event = {
    id: "e",
    date,
    time: "",
    title: "Sin cupo",
    kind: "Día ocupado",
    notes: "",
  };
  const slot = {
    id: "a",
    date,
    time: "10:00",
    status: "Confirmada",
    vehicle: vehicle.id,
    resource: "Bahía 01",
    service: "Diagnóstico",
  };
  const state = { ...base(), appointments: [slot], agendaEvents: [event] };
  assert.throws(
    () => validateOperations(state, records, base()),
    /marcado como ocupado/,
  );
  const saved = validateOperations(state, records, {
    ...base(),
    appointments: [slot],
  });
  assert.deepEqual(saved.agendaEvents, [event]);
  assert.deepEqual(saved.appointments, [slot]);
  assert.deepEqual(
    validateOperations(base(), records, base()).agendaEvents,
    [],
  );
  assert.throws(
    () =>
      validateOperations(
        { ...base(), agendaEvents: [{ ...event, time: "10:00" }] },
        records,
        base(),
      ),
    /agendaEvents/,
  );
});

test("el importe y la resolución de una cotización guardada conservan su integridad", () => {
  const quote = {
    id: "COT-001",
    order: order.id,
    cents: 5000,
    concept: "Revisión",
    status: "Pendiente",
  };
  const state = { ...base(), orders: [order], quotes: [quote] };
  const approved = { ...quote, status: "Autorizada" };
  assert.deepEqual(
    validateOperations({ ...state, quotes: [approved] }, records, state).quotes,
    [approved],
  );
  for (const changed of [
    { ...quote, cents: 6000 },
    { ...quote, concept: "Otro concepto" },
  ]) {
    assert.throws(
      () => validateOperations({ ...state, quotes: [changed] }, records, state),
      /conservan su importe/,
    );
  }
  assert.throws(
    () => validateOperations({ ...state, quotes: [] }, records, state),
    /conservan su importe/,
  );
  assert.throws(
    () => validateOperations(state, records, { ...state, quotes: [approved] }),
    /conservan su importe/,
  );
  assert.throws(
    () => validateOperations({ ...state, quotes: [approved] }, records, base()),
    /pendiente de autorización/,
  );
});
const vehicle = {
  id: "cliente:car",
  name: "Ford Fiesta",
  plate: "TEST11",
  owner: "Cliente",
  color: "Azul",
  km: 0,
};
const records = {
  vehicles: [vehicle],
  requests: [{ id: "request-a", vehicle: vehicle.id }],
};
const order = {
  id: "OT-001",
  vehicle: vehicle.id,
  sourceRequest: "request-a",
  service: "Diagnóstico",
  stage: "Recepción",
  mechanic: "Sin asignar",
  date: today(),
  notes: "Ruido al arrancar",
};

test("la orden conserva su vínculo sin duplicar los vehículos de clientes", () => {
  const state = { ...base(), vehicles: [vehicle], orders: [order] };
  const stored = validateOperations(state, records, base());
  assert.deepEqual(stored.vehicles, []);
  assert.deepEqual(stored.orders, [order]);
  assert.throws(
    () =>
      validateOperations(
        { ...state, orders: [order, { ...order, id: "OT-002" }] },
        records,
        base(),
      ),
    /vinculada/,
  );
});

test("las órdenes en reparación requieren autorización y las citas nuevas no se traslapan", () => {
  const advanced = { ...order, stage: "Reparación" };
  assert.throws(
    () =>
      validateOperations({ ...base(), orders: [advanced] }, records, base()),
    /autorizada/,
  );
  const slot = {
    id: "a",
    date: today(),
    time: "10:00",
    status: "Confirmada",
    vehicle: vehicle.id,
    resource: "Bahía 01",
    service: "Diagnóstico",
  };
  assert.throws(
    () =>
      validateOperations(
        { ...base(), appointments: [slot, { ...slot, id: "b" }] },
        records,
        base(),
      ),
    /ya tiene una cita/,
  );
});
