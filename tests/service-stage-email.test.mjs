import assert from "node:assert/strict";
import test from "node:test";
import nodemailer from "nodemailer";
import { sendPendingStageEmails } from "../lib/service-stage-email.mjs";
import { serviceEmailTarget } from "../src/google-return.mjs";

test("el correo toma el destinatario de la cola privada, omite cuentas sin correo y registra resultados", async (t) => {
  const settings = {
    SUPABASE_SECRET_KEY: "sb_secret_fixture",
    RESEND_API_KEY: "fixture-key",
    SERVICE_EMAIL_FROM: "Taller <avisos@example.com>",
  };
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  const finishes = [];
  let sent = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const input = JSON.parse(options.body);
    if (url.endsWith("/claim_service_stage_email")) {
      assert.equal(input.service_id, "service-a");
      return Response.json([
        {
          id: "event-a",
          request_id: "service-a",
          status: "diagnostico",
          recipient: "client@example.com",
          attempts: 1,
        },
        {
          id: "event-b",
          request_id: "service-a",
          status: "reparacion",
          recipient: null,
          attempts: 1,
        },
      ]);
    }
    if (url === "https://api.resend.com/emails") {
      sent++;
      assert.deepEqual(input.to, ["client@example.com"]);
      assert.match(input.text, /diagnóstico/);
      assert.equal(options.headers["Idempotency-Key"], "taller-stage/event-a");
      return new Response(null, { status: 200 });
    }
    assert.ok(url.endsWith("/finish_service_stage_email"));
    finishes.push([input.event_id, input.result]);
    return new Response(null, { status: 204 });
  });
  await sendPendingStageEmails(
    "https://database.example.com",
    "https://taller.example.com",
    "service-a",
  );
  assert.equal(sent, 1);
  assert.deepEqual(finishes.sort(), [
    ["event-a", "accepted"],
    ["event-b", "skipped"],
  ]);
});

test("Gmail envía avisos usando TLS y la cuenta emisora configurada", async (t) => {
  const values = {
    SUPABASE_SECRET_KEY: "sb_secret_fixture",
    GMAIL_SMTP_USER: "workshop@example.com",
    GMAIL_SMTP_APP_PASSWORD: "abcd efgh ijkl mnop",
  };
  for (const [name, value] of Object.entries(values)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }
  let transportOptions;
  const mail = [];
  const finishes = [];
  t.mock.method(nodemailer, "createTransport", (options) => {
    transportOptions = options;
    return {
      sendMail: async (message) => {
        mail.push(message);
        return { accepted: [message.to[0].address] };
      },
    };
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/claim_service_stage_email"))
      return Response.json([
        {
          id: "event-gmail",
          request_id: "request-gmail",
          status: "listo",
          recipient: "client@example.com",
          attempts: 1,
        },
        {
          id: "event-message",
          request_id: "80491acd-245c-49c4-8a39-6bf811891fa3",
          status: "mensaje-trabajador",
          recipient: "worker@example.com",
          attempts: 1,
          content: "Texto privado de la conversación",
        },
      ]);
    finishes.push(JSON.parse(options.body));
    return new Response(null, { status: 204 });
  });
  await sendPendingStageEmails(
    "https://database.example.com",
    "https://workshop.example.com",
  );
  assert.equal(transportOptions.host, "smtp.gmail.com");
  assert.equal(transportOptions.secure, true);
  assert.equal(transportOptions.auth.pass, "abcdefghijklmnop");
  assert.equal(mail[0].from.address, values.GMAIL_SMTP_USER);
  assert.equal(mail[0].to[0].address, "client@example.com");
  assert.match(mail[0].text, /Listo para entrega/);
  assert.equal(mail[1].to[0].address, "worker@example.com");
  assert.match(mail[1].subject, /Nuevo mensaje/);
  assert.match(mail[1].text, /canal=trabajador#mi-taller\/mensajes/);
  assert.doesNotMatch(mail[1].text, /Texto privado/);
  assert.deepEqual(
    finishes.map(({ result }) => result),
    ["accepted", "accepted"],
  );
});

test("el destino del aviso conserva el servicio y solo abre rutas internas", () => {
  const id = "80491acd-245c-49c4-8a39-6bf811891fa3";
  assert.equal(
    serviceEmailTarget(id, "administrador"),
    `/?servicio=${id}&canal=administrador#mi-taller/mensajes`,
  );
  assert.equal(
    serviceEmailTarget(id, "https://example.com"),
    `/?servicio=${id}#mi-taller`,
  );
  assert.equal(serviceEmailTarget("//example.com", "trabajador"), "");
});
