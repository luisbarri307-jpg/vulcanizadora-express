import test from "node:test";
import assert from "node:assert/strict";
import { answerPortal, answerWorkshop } from "../src/workshop-answers.mjs";
import { calendarMonth } from "../src/workshop-calendar.mjs";

const counts = {
  quotes: 3,
  appointments: 2,
  lowStock: ["Filtro de aire"],
  requests: 5,
  orders: 6,
};

const portalRecords = {
  requests: [
    {
      id: "one",
      service: "Alineación",
      status: "listo",
      customer_id: "client",
      assigned_worker: "worker",
      vehicle_id: "car",
    },
    {
      id: "two",
      service: "Cambio de aceite",
      status: "recibida",
      customer_id: "other",
      assigned_worker: "other-worker",
      vehicle_id: "other-car",
    },
    {
      id: "three",
      service: "Revisión de frenos",
      status: "recibida",
      customer_id: "client",
      assigned_worker: "other-worker",
      vehicle_id: "car",
    },
  ],
  vehicles: [
    {
      id: "car",
      make: "Nissan",
      model: "Versa",
      plate: "123ABC",
      customer_id: "client",
    },
  ],
};
const states = { listo: "Listo", recibida: "Recibida" };

test("el asistente del cliente muestra sus servicios y enlaza la ficha que coincide", () => {
  const ask = (question) =>
    answerPortal(
      question,
      { id: "client", role: "cliente" },
      portalRecords,
      states,
      false,
    );
  const summary = ask("¿Cómo van mis servicios?");
  assert.match(summary.text, /Alineación.*Nissan Versa.*Listo/);
  assert.match(summary.text, /Revisión de frenos/);
  assert.doesNotMatch(summary.text, /Cambio de aceite/);
  assert.equal(ask("¿Cuáles están listos?").route, "solicitudes/one");
  assert.equal(ask("¿Cómo contacto al taller?").route, "mensajes");
  assert.equal(ask("¿Cómo agrego un auto?").route, "vehiculos");
  assert.equal(ask("¿Cómo asigno trabajadores?").route, undefined);
});

test("el asistente del trabajador se limita a sus asignaciones y acciones del portal", () => {
  const ask = (question) =>
    answerPortal(
      question,
      { id: "worker", role: "trabajador" },
      portalRecords,
      states,
      false,
    );
  const summary = ask("¿Qué servicios tengo asignados?");
  assert.match(summary.text, /Alineación.*Nissan Versa.*Listo/);
  assert.doesNotMatch(summary.text, /Cambio de aceite|Revisión de frenos/);
  assert.match(ask("¿Cómo publico un avance?").text, /Seguimiento/);
  assert.equal(ask("¿Cómo agrego un auto?").route, undefined);
  assert.equal(ask("¿Qué falta reponer en inventario?").route, undefined);
  assert.equal(ask("¿Cuántas citas hay hoy?").route, undefined);
  assert.equal(ask("¿Dónde veo el auto en 3D?").route, "visor");
  assert.equal(ask("¿Cómo cambio mi foto de perfil?").route, "perfil");
});

test("el chat usa las cifras del taller y enlaza con el módulo correspondiente", () => {
  const agenda = answerWorkshop("¿Cuántas citas hay hoy?", counts);
  assert.equal(agenda.route, "agenda");
  assert.match(agenda.text, /Citas confirmadas hoy · 2/);
  assert.match(
    answerWorkshop("¿Qué insumos debo reponer?", counts).text,
    /Filtro de aire/,
  );
});

test("el chat conserva la preparación de fichas y distingue situaciones urgentes", () => {
  assert.equal(answerWorkshop("El auto vibra al frenar", counts).review, true);
  assert.match(
    answerWorkshop("El auto se quedó sin frenos", counts).text,
    /lugar seguro/,
  );
  assert.equal(
    answerWorkshop("Cuéntame de astronomía", counts).route,
    undefined,
  );
});

test("el calendario inicia en lunes y navega entre años", () => {
  const month = calendarMonth("2027-01", -1);
  assert.equal(month.key, "2026-12");
  assert.equal(month.days[0], "2026-11-30");
  assert.equal(month.days.length, 42);
  assert.ok(calendarMonth("2028-02").days.includes("2028-02-29"));
});

test("el asistente distingue citas, eventos y fechas en preguntas de seguimiento", () => {
  const data = {
    ...counts,
    agenda: {
      today: "2026-11-27",
      selected: "2026-11-29",
      appointments: [
        {
          date: "2026-11-27",
          time: "09:00",
          status: "Cancelada",
          service: "Revisión cancelada",
          resource: "Bahía 02",
        },
        {
          date: "2026-11-28",
          time: "09:30",
          status: "Confirmada",
          service: "Alineación",
          resource: "Bahía 01",
        },
      ],
      events: [
        {
          date: "2026-11-27",
          kind: "Junta",
          title: "Equipo",
          time: "11:30",
          notes: "",
        },
      ],
    },
  };
  const first = answerWorkshop("¿Qué tenemos hoy en el calendario?", data);
  assert.match(first.text, /Citas confirmadas hoy · 0/);
  assert.match(first.text, /Eventos · 1/);
  assert.match(first.text, /11:30 · Junta · Equipo/);
  assert.doesNotMatch(first.text, /cancelada/);
  assert.match(
    answerWorkshop("¿Y mañana?", data, first.agendaContext).text,
    /09:30 · Alineación/,
  );
  assert.match(
    answerWorkshop("¿Qué hay en agenda el 28\/11?", data).text,
    /Citas confirmadas 28\/11\/2026 · 1/,
  );
  assert.match(answerWorkshop("qué puedes hacer", data).text, /calendario/);
});
