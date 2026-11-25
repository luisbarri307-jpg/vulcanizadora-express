import { test } from "node:test";
import assert from "node:assert/strict";
import {
  seed,
  today,
  amount,
  totals,
  reserve,
  advance,
  stockChange,
} from "../src/domain.mjs";
test("importes exactos en centavos y rechazo de valores inválidos", () => {
  assert.equal(amount("12.34"), 1234);
  for (const x of ["0", "-1", "NaN", "1.001", "1e5"])
    assert.throws(() => amount(x));
});
test("balance se calcula de movimientos, sin sumar cotizaciones", () =>
  assert.deepEqual(totals(seed().ledger), {
    income: 180000,
    expense: 65000,
    balance: 115000,
  }));
test("citas detectan traslapes de recurso y de vehículo", () => {
  const s = seed();
  const slot = { ...s.appointments[0], time: "09:15" };
  assert.throws(() => reserve(s.appointments, slot));
  assert.throws(() =>
    reserve(s.appointments, { ...slot, resource: "Bahía 02" }),
  );
  assert.equal(
    reserve(s.appointments, { ...slot, time: "09:30" }).status,
    "Confirmada",
  );
});
test("cita cancelada libera espacio y fin de jornada respeta duración", () => {
  const slot = { ...seed().appointments[0], date: today() };
  assert.equal(
    reserve([{ ...slot, status: "Cancelada" }], slot).status,
    "Confirmada",
  );
  assert.throws(() => reserve([], { ...slot, time: "17:45" }));
});
test("sin autorización no se puede iniciar reparación", () => {
  const order = { ...seed().orders[0], stage: "Cotización" };
  assert.throws(() => advance(order, []));
  assert.equal(
    advance(order, [{ order: order.id, status: "Autorizada" }]).stage,
    "Autorizado",
  );
});
test("una orden entregada no vuelve a avanzar", () =>
  assert.throws(() =>
    advance({ ...seed().orders[0], stage: "Entregado" }, []),
  ));
test("inventario no permite negativos ni fracciones", () => {
  const p = { stock: 1 };
  assert.equal(stockChange(p, -1).stock, 0);
  assert.throws(() => stockChange(p, -2));
  assert.throws(() => stockChange(p, 0.5));
});
test("agenda rechaza fechas imposibles o con formato incorrecto", () => {
  const slot = seed().appointments[0];
  for (const date of ["2099-02-30", "2099-13-01", "mañana", "2099-1-1"])
    assert.throws(() => reserve([], { ...slot, date }));
});
test("agenda rechaza recursos desconocidos", () => {
  assert.throws(() =>
    reserve([], { ...seed().appointments[0], resource: "Bahía inexistente" }),
  );
});
test("inventario rechaza existencias dañadas y desbordamientos", () => {
  for (const stock of [NaN, Infinity, -1, 1.5, Number.MAX_SAFE_INTEGER])
    assert.throws(() => stockChange({ stock }, 1));
});
