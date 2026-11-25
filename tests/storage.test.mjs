import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../src/domain.mjs";
import { parseStoredData } from "../src/storage.mjs";

test("recupera datos anteriores sin borrar registros y añade borrador vacío", () => {
  const data = seed();
  delete data.assistantDraft;
  const restored = parseStoredData(JSON.stringify(data));
  assert.deepEqual(restored.orders, data.orders);
  assert.equal(restored.assistantDraft, "");
});
test("conserva las notas del asistente al recuperar la sesión", () => {
  const data = { ...seed(), assistantDraft: "QA: vibración al frenar." };
  assert.equal(
    parseStoredData(JSON.stringify(data)).assistantDraft,
    data.assistantDraft,
  );
});
test("rechaza JSON dañado, null y versiones desconocidas", () => {
  for (const raw of [
    "{",
    "null",
    "{}",
    JSON.stringify({ ...seed(), version: 2 }),
  ])
    assert.throws(() => parseStoredData(raw));
});
test("rechaza registros incompletos sin cambiar el original", () => {
  for (const key of [
    "vehicles",
    "orders",
    "quotes",
    "appointments",
    "inventory",
    "ledger",
    "notifications",
  ]) {
    const data = seed();
    data[key].push(null);
    const raw = JSON.stringify(data);
    assert.throws(() => parseStoredData(raw));
    assert.equal(JSON.stringify(data), raw);
  }
});
test("rechaza saldos negativos, IDs duplicados y referencias rotas", () => {
  const a = seed();
  a.inventory[0].stock = -1;
  assert.throws(() => parseStoredData(JSON.stringify(a)));
  const b = seed();
  b.vehicles.push({ ...b.vehicles[0] });
  assert.throws(() => parseStoredData(JSON.stringify(b)));
  const c = seed();
  c.orders[0].vehicle = "no-existe";
  assert.throws(() => parseStoredData(JSON.stringify(c)));
  const d = seed();
  d.ledger[0].cents = 1.5;
  assert.throws(() => parseStoredData(JSON.stringify(d)));
});
