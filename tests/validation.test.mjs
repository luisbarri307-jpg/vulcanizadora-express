import { test } from "node:test";
import assert from "node:assert/strict";
import {
  registrationInput,
  validateAccount,
  validateEmail,
  validateVehicle,
  validatePlate,
  validateRequest,
} from "../src/validation.mjs";
import { validateOperationFields } from "../src/storage.mjs";

test("las placas de registros nuevos conservan letras y números en formato canónico", () => {
  assert.equal(validatePlate(" abc-12 3 "), "ABC123");
  for (const invalid of [
    "123456",
    "ABCDEF",
    "A1",
    "ABC--123",
    "ABC\t123",
    "ABC\n123",
    "ＡBC123",
    "Aß123",
    "ABC/123",
  ])
    assert.throws(() => validatePlate(invalid));
});

test("el formulario conserva ambos nombres durante el registro y permite acentos", () => {
  const valid = {
    first_name: "  María-José ",
    last_name: "D’Ávila Pérez",
    email: " Persona+Taller@Example.com ",
    password: "Pass phrase!+12",
  };
  assert.deepEqual(validateAccount(registrationInput(valid)), {
    full_name: "María-José D’Ávila Pérez",
    email: "persona+taller@example.com",
    password: valid.password,
  });
  assert.throws(() => registrationInput({ ...valid, last_name: "Pérez 123" }));
  assert.throws(() => validateEmail({ email: "persona@-example.com" }));
  assert.throws(() =>
    validateVehicle({ make: "Ford?", model: "F-150", plate: "ABC123" }),
  );
});

test("el panel respeta la clase de texto de cada campo", () => {
  const inventory = [{ id: "part1", name: "Filtro", sku: "FIL-1/2" }];
  assert.doesNotThrow(() => validateOperationFields({ inventory }, {}));
  assert.throws(
    () =>
      validateOperationFields(
        { inventory: [{ ...inventory[0], sku: "DOS PALABRAS" }] },
        {},
      ),
    /SKU/,
  );
  assert.throws(
    () =>
      validateOperationFields(
        { agendaEvents: [{ id: "event1", title: "Día\nOcupado", notes: "" }] },
        {},
      ),
    /título/,
  );
  assert.doesNotThrow(() =>
    validateOperationFields(
      {
        agendaEvents: [
          { id: "event1", title: "Junta", notes: "Parte 1\nParte 2" },
        ],
      },
      {},
    ),
  );
});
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
