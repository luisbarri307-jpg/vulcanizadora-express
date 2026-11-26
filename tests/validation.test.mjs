import { test } from "node:test";
import assert from "node:assert/strict";
import { validateVehicle, validateRequest } from "../src/validation.mjs";
test("formularios descartan roles y propietarios enviados por el navegador", () => {
  assert.deepEqual(
    validateVehicle({
      make: " Ford ",
      model: "Fiesta",
      plate: " abc123 ",
      customer_id: "other",
      role: "administrador",
    }),
    { make: "Ford", model: "Fiesta", plate: "ABC123" },
  );
});
test("solicitud exige vehículo UUID y descripción con límite", () => {
  assert.throws(() =>
    validateRequest({
      vehicle_id: "bad",
      service: "Diagnóstico",
      description: "Ruido",
    }),
  );
  assert.throws(() =>
    validateRequest({
      vehicle_id: "11111111-1111-1111-1111-111111111111",
      service: "Diagnóstico",
      description: "x".repeat(2001),
    }),
  );
});
