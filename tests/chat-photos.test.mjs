import test from "node:test";
import assert from "node:assert/strict";
import { validateMessage, VEHICLE_PHOTO_NOTICE } from "../src/validation.mjs";
import { isVehicleSubject } from "../lib/vehicle-photo.mjs";
import { handler } from "../lib/workshop.mjs";

const thread = {
  request_id: "11111111-1111-4111-8111-111111111111",
  channel: "administrador",
};

test("un adjunto para un servicio eliminado devuelve un error recuperable antes de iniciar la revisión", async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async (url) => {
    if (url.endsWith("/auth/v1/user"))
      return Response.json({ id: thread.request_id });
    if (url.includes("/profiles?"))
      return Response.json([{ id: thread.request_id, role: "administrador" }]);
    if (url.includes("/service_requests?")) return Response.json([]);
    if (url.includes("/service_messages?")) return Response.json([]);
    assert.fail("No debe empezar una revisión para un servicio eliminado");
  };
  for (const method of ["POST", "GET"]) {
    let result;
    const response = {
      setHeader() {},
      end(data) {
        result = JSON.parse(data);
      },
    };
    await handler(
      {
        method,
        url: "/api/messages?" + new URLSearchParams(thread),
        headers: {
          cookie: "te_session=test.token",
          origin: "http://127.0.0.1:5190",
        },
        body: { ...thread, content: "", photo: "prueba" },
      },
      response,
    );
    assert.equal(response.statusCode, 404);
    assert.equal(result.code, "thread_unavailable");
  }
});

test("un adjunto admite comentario opcional y el chat rechaza mensajes vacíos sin foto", () => {
  assert.throws(() => validateMessage({ ...thread, content: "" }), {
    status: 400,
  });
  assert.deepEqual(validateMessage({ ...thread, content: "   " }, true), {
    ...thread,
    content: "",
  });
  assert.throws(
    () => validateMessage({ ...thread, content: "a".repeat(2001) }, true),
    { status: 400 },
  );
});

test("el filtro de fotos exige un auto como sujeto y comparte el aviso", () => {
  const car = { class: "car", score: 0.95, bbox: [0, 0, 80, 70] };
  assert.equal(isVehicleSubject([car], 100, 100), true);
  const partlyVisible = { ...car, score: 0.43, bbox: [0, 0, 65, 70] };
  assert.equal(isVehicleSubject([partlyVisible], 100, 100), true);
  const closeup = { ...car, score: 0.34, bbox: [0, 0, 95, 85] };
  assert.equal(isVehicleSubject([closeup], 100, 100), false);
  assert.equal(isVehicleSubject([closeup], 100, 100, true), true);
  assert.equal(
    isVehicleSubject([{ ...closeup, class: "motorcycle" }], 100, 100, true),
    false,
  );
  assert.equal(isVehicleSubject([{ ...car, class: "dog" }], 100, 100), false);
  assert.equal(
    isVehicleSubject([car, { ...car, class: "person" }], 100, 100),
    false,
  );
  assert.match(VEHICLE_PHOTO_NOTICE, /^Solo se permiten imágenes/);
});
