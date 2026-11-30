import nodemailer from "nodemailer";

export const serviceEmailTopic = "workshop-service-email";
const messageChannels = {
  "mensaje-trabajador": "trabajador",
  "mensaje-administrador": "administrador",
};
const titles = {
  recibida: "Recibida",
  diagnostico: "En diagnóstico",
  reparacion: "En reparación",
  listo: "Listo para entrega",
};

export function stageEmailConfigured() {
  return Boolean(
    process.env.SUPABASE_SECRET_KEY &&
      ((process.env.GMAIL_SMTP_USER && process.env.GMAIL_SMTP_APP_PASSWORD) ||
        (process.env.RESEND_API_KEY && process.env.SERVICE_EMAIL_FROM)),
  );
}

export async function sendPendingStageEmails(url, origin, requestId = null) {
  if (!stageEmailConfigured()) return;
  const key = process.env.SUPABASE_SECRET_KEY;
  const rpc = async (name, data) => {
    const response = await fetch(url + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: key,
        ...(key.startsWith("eyJ") ? { Authorization: "Bearer " + key } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw Error("No se pudo procesar la cola de correos.");
    if (name === "claim_service_stage_email") return response.json();
  };
  const events = await rpc("claim_service_stage_email", {
    service_id: requestId,
  });
  const gmailUser = process.env.GMAIL_SMTP_USER;
  const gmailPassword = process.env.GMAIL_SMTP_APP_PASSWORD;
  const smtp =
    gmailUser && gmailPassword && events.some((event) => event.recipient)
      ? nodemailer.createTransport({
          host: "smtp.gmail.com",
          port: 465,
          secure: true,
          auth: { user: gmailUser, pass: gmailPassword.replace(/\s/g, "") },
          connectionTimeout: 5000,
          greetingTimeout: 5000,
          socketTimeout: 8000,
          disableFileAccess: true,
          disableUrlAccess: true,
        })
      : null;
  const results = await Promise.all(
    events.map(async (event) => {
      let result = "skipped";
      const channel = Object.hasOwn(messageChannels, event.status)
        ? messageChannels[event.status]
        : null;
      const state = Object.hasOwn(titles, event.status)
        ? titles[event.status]
        : null;
      if (event.recipient && (channel || state)) {
        const url = new URL("/", origin);
        url.searchParams.set("servicio", event.request_id);
        if (channel) url.searchParams.set("canal", channel);
        url.hash = channel ? "mi-taller/mensajes" : "mi-taller";
        const subject =
          "Taller Express · " + (channel ? "Nuevo mensaje" : state);
        const notice = channel
          ? "Tienes un mensaje nuevo sobre un servicio en Taller Express."
          : `El estado de tu servicio en Taller Express cambió a «${state}».`;
        const text = `${notice}\n\nEntra en tu cuenta para consultar los detalles:\n${url}`;
        try {
          if (smtp) {
            const receipt = await smtp.sendMail({
              from: { name: "Taller Express", address: gmailUser },
              to: [{ name: "", address: event.recipient }],
              subject,
              text,
              messageId: `<stage.${event.id}@gmail.com>`,
            });
            result = receipt.accepted?.length ? "accepted" : "failed";
          } else {
            const response = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: "Bearer " + process.env.RESEND_API_KEY,
                "Content-Type": "application/json",
                "Idempotency-Key": "taller-stage/" + event.id,
              },
              body: JSON.stringify({
                from: process.env.SERVICE_EMAIL_FROM,
                to: [event.recipient],
                subject,
                text,
              }),
              signal: AbortSignal.timeout(4000),
            });
            result = response.ok
              ? "accepted"
              : [409, 429].includes(response.status) || response.status >= 500
                ? "retry"
                : "failed";
          }
        } catch (error) {
          result =
            smtp && (error.code === "EAUTH" || error.responseCode >= 500)
              ? "failed"
              : "retry";
        }
      }
      await rpc("finish_service_stage_email", {
        event_id: event.id,
        attempt: event.attempts,
        result,
      });
      if (result === "failed" || result === "retry")
        console.warn(JSON.stringify({ event: "stage_email_delivery", result }));
      return result;
    }),
  );
  return {
    more: events.length === 3,
    retry: results.some(
      (result, index) => result === "retry" && events[index].attempts < 5,
    ),
  };
}

export async function scheduleServiceEmails(url, origin, requestId) {
  if (!stageEmailConfigured()) return;
  try {
    if (process.env.VERCEL) {
      const { send } = await import("@vercel/queue");
      await send(serviceEmailTopic, { requestId }, { retentionSeconds: 3600 });
    } else {
      await sendPendingStageEmails(url, origin, requestId);
    }
  } catch {
    console.warn(JSON.stringify({ event: "service_email_queue_unavailable" }));
  }
}
