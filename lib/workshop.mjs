import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  scheduleServiceEmails,
  sendPendingStageEmails,
} from "./service-stage-email.mjs";
import { brotliCompress, constants as zlib } from "node:zlib";
import { promisify } from "node:util";
import { sealPhotoJob, photoTopic } from "./photo-jobs.mjs";
import { validateOperations, workshopRecords } from "./operations.mjs";
import { googleFailure, serviceEmailTarget } from "../src/google-return.mjs";
import {
  validateVehicle,
  validateRequest,
  validateAccount,
  validateLogin,
  validateEmail,
  validateDirectory,
  validateThread,
  validateMessage,
  validateServiceProgress,
  UUID,
  ROLES,
} from "../src/validation.mjs";
const url = "https://tzgnunvnwducgzhdckdk.supabase.co";
const key = "sb_publishable_i98gG9LBPjwIG5O8mhYCxw_swM4XKbw";
const port = Number(process.env.PORT || 5190);
const origin =
  process.env.APP_ORIGIN ||
  (process.env.VERCEL
    ? "https://taller-express-20.vercel.app"
    : "http://127.0.0.1:" + port);
const rates = new Map();
const loginFailures = new Map();
const loginWindow = 10 * 60 * 1000;
const allowedOrigins = new Set([
  origin,
  ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
    .filter(Boolean)
    .map((host) => "https://" + host),
]);
const fail = (status, message, code) =>
  Object.assign(new Error(message), { status, code });
const cookie = (id, age = 3600, name = "te_session") =>
  name +
  "=" +
  id +
  "; HttpOnly; SameSite=Lax; Path=/; Max-Age=" +
  age +
  (origin.startsWith("https:") ? "; Secure" : "");
const readCookie = (req, name) =>
  req.headers.cookie
    ?.split("; ")
    .find((v) => v.startsWith(name + "="))
    ?.slice(name.length + 1);
const sid = (req) => readCookie(req, "te_session");
export async function remote(
  path,
  method = "GET",
  body,
  token,
  prefer = "return=representation",
) {
  const r = await fetch(url + path, {
    method,
    headers: {
      apikey: key,
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      Prefer: prefer,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await r.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!r.ok) {
    const code = data?.error_code || data?.code;
    const messages = {
      23505:
        "Ese vehículo ya está registrado o ya existe una solicitud abierta de ese servicio.",
      23514: "Los datos no cumplen las reglas del formulario.",
      23503: "El vehículo o trabajador seleccionado ya no está disponible.",
      invalid_credentials: "Correo o contraseña incorrectos.",
      email_not_confirmed: "Confirma tu correo antes de entrar.",
      over_email_send_rate_limit:
        "No se pudo enviar otro correo todavía. Si ya creaste la cuenta, inicia sesión con tu contraseña.",
      over_request_rate_limit:
        "El acceso temporalmente no está disponible. Intenta iniciar sesión con tu contraseña.",
      email_address_not_authorized:
        "El taller aún no puede enviar confirmaciones a nuevos correos. Usa Continuar con Google para crear tu cuenta con tu correo de Google.",
      user_already_exists: "Ya existe una cuenta con este correo.",
    };
    throw fail(
      code === "23505" ? 409 : r.status >= 500 ? 502 : r.status,
      messages[code] ||
        "No se pudo completar la operación. Revisa los datos e inténtalo de nuevo.",
      code,
    );
  }
  return data;
}
async function body(req, maxBytes = 16384) {
  if (req.body !== undefined) {
    if (Buffer.byteLength(JSON.stringify(req.body)) > maxBytes)
      throw fail(413, "Formulario demasiado grande.");
    let value;
    try {
      value = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    } catch {
      throw fail(400, "Formulario no válido.");
    }
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw fail(400, "Formulario no válido.");
    return value;
  }
  let chunks = [],
    n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > maxBytes) throw fail(413, "Formulario demasiado grande.");
    chunks.push(c);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString() || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw Error();
    return value;
  } catch {
    throw fail(400, "Formulario no válido.");
  }
}
function limit(req) {
  const ip = process.env.VERCEL
    ? String(req.headers["x-forwarded-for"] || req.socket.remoteAddress).split(
        ",",
      )[0]
    : req.socket.remoteAddress;
  for (const [key, value] of rates)
    if (value.until < Date.now()) rates.delete(key);
  const now = Date.now();
  let x = rates.get(ip);
  if (!x || now > x.until) {
    x = { n: 0, until: now + 600000 };
    rates.set(ip, x);
  }
  if (++x.n > 20) throw fail(429, "Demasiados intentos. Espera 10 minutos.");
}
function loginBucket(req, email) {
  const address =
    (process.env.VERCEL && req.headers["x-vercel-forwarded-for"]) ||
    req.socket?.remoteAddress ||
    "unknown";
  return createHash("sha256")
    .update(String(address) + "\0" + email)
    .digest("hex");
}
async function identity(req) {
  const token = sid(req);
  if (!token || token.length > 4096 || !/^[A-Za-z0-9_.-]+$/.test(token))
    throw fail(401, "Inicia sesión para continuar.");
  const s = { token };
  const user = await remote("/auth/v1/user", "GET", undefined, s.token);
  if (user.is_anonymous === true)
    throw fail(403, "Entra con una cuenta registrada para continuar.");
  const [profile] = await remote(
    "/rest/v1/profiles?id=eq." + user.id + "&select=*",
    "GET",
    undefined,
    s.token,
  );
  if (!profile) throw fail(403, "El perfil todavía no está disponible.");
  return { s, user, profile };
}
function establish(res, t) {
  res.setHeader(
    "Set-Cookie",
    cookie(t.access_token, Math.min(t.expires_in || 3600, 3600)),
  );
}
async function api(req, res, path) {
  res.setHeader("Cache-Control", "no-store");
  if (path === "/api/service-email" && req.method === "GET") {
    const secret = process.env.CRON_SECRET;
    const actual = Buffer.from(req.headers.authorization || "");
    const expected = Buffer.from("Bearer " + (secret || ""));
    if (
      !secret ||
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected)
    )
      throw fail(401, "Acceso no permitido.");
    for (let batch = 0; batch < 3; batch++) {
      if (!(await drainServiceEmails())?.more) break;
    }
    return { ok: true };
  }
  const requestOrigin = req.headers.origin;
  if (req.method !== "GET" && !allowedOrigins.has(requestOrigin))
    throw fail(403, "Origen de solicitud no permitido.");
  const input =
    req.method === "GET"
      ? {}
      : await body(
          req,
          path === "/api/asistente"
            ? 6_000_000
            : path === "/api/profile"
            ? 350_000
            : ["/api/requests", "/api/operations", "/api/messages"].includes(
                  path,
                )
              ? 2_016_384
              : undefined,
        );
  if (path === "/api/asistente" && req.method === "POST") {
    const { handleAsistenteApi } = await import("./gemini-assistant.mjs");
    return await handleAsistenteApi(input);
  }
  if (path === "/api/google-status" && req.method === "GET") {
    const settings = await remote("/auth/v1/settings");
    return { enabled: settings.external?.google === true };
  }
  if (path === "/api/google" && req.method === "POST") {
    const { role } = input;
    if (!ROLES.includes(role)) throw fail(400, "Selecciona un perfil válido.");
    const settings = await remote("/auth/v1/settings");
    if (!settings.external?.google)
      throw fail(503, "El inicio con Google todavía no está habilitado.");
    const verifier = randomBytes(32).toString("base64url");
    const auth = new URL(url + "/auth/v1/authorize");
    auth.search = new URLSearchParams({
      provider: "google",
      redirect_to: origin + "/api/google",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "s256",
      prompt: "select_account",
    }).toString();
    const target = serviceEmailTarget(input.service, input.channel);
    const suffix = target ? `.${input.service}.${input.channel === "administrador" || input.channel === "trabajador" ? input.channel : "estado"}` : "";
    res.setHeader("Set-Cookie", cookie(verifier + "." + role + suffix, 600, "te_google"));
    return { url: auth.href };
  }
  if (path === "/api/google" && req.method === "GET") {
    const clear = cookie("", 0, "te_google");
    res.setHeader("Set-Cookie", clear);
    const flow = /^([\w-]{43})\.(cliente|trabajador|administrador)(?:\.([\da-f-]{36})\.(trabajador|administrador|estado))?$/i.exec(
      readCookie(req, "te_google") || "",
    );
    const [, verifier, role = "cliente", service, channel] = flow || [];
    const target = serviceEmailTarget(service, channel);
    const params = new URL(req.url, origin).searchParams;
    const code = params.get("code");
    const reported = params.get("reason");
    let reason = ["configuracion", "cancelado"].includes(reported)
      ? reported
      : googleFailure(params);
    if (code && !flow) reason = "expirado";
    let destination;
    if (flow && code && UUID.test(code)) {
      try {
        const t = await remote("/auth/v1/token?grant_type=pkce", "POST", {
          auth_code: code,
          code_verifier: verifier,
        });
        if (t?.access_token && UUID.test(t.user?.id || "")) {
          const [profile] = await remote(
            "/rest/v1/profiles?id=eq." + t.user.id + "&select=role",
            "GET",
            undefined,
            t.access_token,
          );
          if (profile?.role === role) {
            res.setHeader("Set-Cookie", [
              clear,
              cookie(t.access_token, Math.min(t.expires_in || 3600, 3600)),
            ]);
            destination = target || "/#mi-taller";
          } else {
            await remote(
              "/auth/v1/logout?scope=local",
              "POST",
              {},
              t.access_token,
            ).catch(() => {});
            reason = "perfil";
          }
        }
      } catch (error) {
        if (
          [
            "bad_code_verifier",
            "flow_state_not_found",
            "flow_state_expired",
          ].includes(error.code)
        )
          reason = "expirado";
      }
    }
    res.statusCode = 303;
    const retry = new URL(target || "/", origin);
    retry.searchParams.set("google", reason);
    res.setHeader("Location", destination || retry.pathname + retry.search + "#acceso/" + role);
    res.end();
    return;
  }
  if (path === "/api/register" && req.method === "POST") {
    const account = validateAccount(input);
    let t;
    try {
      t = await remote(
        "/auth/v1/signup?redirect_to=" + encodeURIComponent(origin),
        "POST",
        {
          email: account.email,
          password: account.password,
          data: { full_name: account.full_name },
        },
      );
    } catch (e) {
      if (e.code === "user_already_exists") {
        throw fail(
          409,
          "Esta cuenta ya existe. Usa tu contraseña para iniciar sesión.",
          e.code,
        );
      }
      throw e;
    }
    if (t.access_token) {
      establish(res, t);
      return { active: true };
    }
    return {
      message:
        "Revisa tu correo para confirmar la cuenta. Si ya estabas registrado, entra con tu contraseña.",
    };
  }
  if (path === "/api/login" && req.method === "POST") {
    const credentials = validateLogin(input);
    const now = Date.now();
    for (const [bucket, attempt] of loginFailures) {
      if (attempt.until <= now) loginFailures.delete(bucket);
    }
    const bucket = loginBucket(req, credentials.email);
    const attempt = loginFailures.get(bucket) ?? {
      failures: 0,
      pending: 0,
      until: now + loginWindow,
    };
    if (
      attempt.failures + attempt.pending >= 10 ||
      (loginFailures.size >= 10_000 && !loginFailures.has(bucket))
    )
      throw fail(
        429,
        "Demasiados intentos. Espera 10 minutos.",
        "login_rate_limit",
      );
    loginFailures.set(bucket, attempt);
    attempt.pending++;
    let t;
    try {
      t = await remote("/auth/v1/token?grant_type=password", "POST", {
        email: credentials.email,
        password: credentials.password,
      });
      attempt.failures = 0;
    } catch (error) {
      if (error.code === "invalid_credentials") attempt.failures++;
      throw error;
    } finally {
      attempt.pending--;
      if (
        !attempt.failures &&
        !attempt.pending &&
        loginFailures.get(bucket) === attempt
      )
        loginFailures.delete(bucket);
    }
    const [p] = await remote(
      "/rest/v1/profiles?id=eq." + t.user.id + "&select=role",
      "GET",
      undefined,
      t.access_token,
    );
    if (credentials.role !== p?.role) {
      await remote("/auth/v1/logout", "POST", {}, t.access_token).catch(
        () => {},
      );
      throw fail(
        403,
        "Esta cuenta no tiene acceso a ese apartado. Selecciona tu perfil correcto.",
      );
    }
    establish(res, t);
    return { ok: true };
  }
  if (path === "/api/logout" && req.method === "POST") {
    const token = sid(req);
    const s = token ? { token } : null;
    res.setHeader("Set-Cookie", cookie("", 0));
    if (s) await remote("/auth/v1/logout", "POST", {}, s.token).catch(() => {});
    return { ok: true };
  }
  if (path === "/api/session" && req.method === "GET") {
    try {
      const { user, profile } = await identity(req);
      return { profile, email: user.email };
    } catch (e) {
      if (e.status === 401 || e.status === 403) return { profile: null };
      throw e;
    }
  }
  const { s, profile } = await identity(req);
  if (path === "/api/operations" && ["GET", "POST"].includes(req.method)) {
    if (profile.role !== "administrador")
      throw fail(403, "Acceso solo para administración.");
    const [rows, records] = await Promise.all([
      remote(
        "/rest/v1/workshop_operations?id=eq.1&select=data,revision",
        "GET",
        undefined,
        s.token,
      ),
      workshopRecords(remote, s.token),
    ]);
    const current = rows[0];
    if (!current) throw fail(503, "El centro de operación no está disponible.");
    const response = ({ data, revision }) => ({
      revision,
      data: { ...data, vehicles: [...data.vehicles, ...records.vehicles] },
      requests: records.requests,
      workers: records.workers,
    });
    if (req.method === "GET") return response(current);
    if (!Number.isSafeInteger(input.revision) || input.revision < 0)
      throw fail(400, "Versión del taller no válida.");
    const conflict = () =>
      fail(
        409,
        "Otra sesión actualizó el taller. Recarga los datos e inténtalo de nuevo.",
        "operations_conflict",
      );
    if (current.revision !== input.revision) throw conflict();
    const data = validateOperations(input.data, records, current.data);
    const [saved] = await remote(
      "/rest/v1/workshop_operations?id=eq.1&revision=eq." +
        input.revision +
        "&select=data,revision",
      "PATCH",
      { revision: input.revision + 1, data },
      s.token,
    );
    if (!saved) throw conflict();
    return response(saved);
  }
  if (path === "/api/service-detail" && ["GET", "POST"].includes(req.method)) {
    const id = new URL(req.url, origin).searchParams.get("id");
    if (!id || !UUID.test(id)) throw fail(400, "Servicio no válido.");
    if (req.method === "POST") {
      if (!["administrador", "trabajador"].includes(profile.role))
        throw fail(403, "Solo el equipo puede publicar avances.");
      const progress = validateServiceProgress(input);
      const [entry] = await remote(
        "/rest/v1/service_progress",
        "POST",
        { ...progress, request_id: id },
        s.token,
      );
      return entry;
    }
    const customer = profile.role === "cliente";
    const [[row], [contacts], activity, progress, participants] =
      await Promise.all([
        remote(
          "/rest/v1/service_requests?select=*,vehicle:vehicles!service_requests_vehicle_id_customer_id_fkey(id,make,model,plate)&id=eq." +
            id,
          "GET",
          undefined,
          s.token,
        ),
        customer
          ? [{ customer_name: profile.full_name, worker_name: null }]
          : remote(
              "/rest/v1/rpc/service_contact_names",
              "POST",
              { service_id: id },
              s.token,
            ),
        customer
          ? []
          : remote(
              "/rest/v1/service_activity?select=id,kind,value,happened_at&order=id.desc&limit=50&request_id=eq." +
                id,
              "GET",
              undefined,
              s.token,
            ),
        remote(
          "/rest/v1/service_progress?select=id,phase,zone,title,note,created_at&order=created_at.desc,id.desc&request_id=eq." +
            id,
          "GET",
          undefined,
          s.token,
        ),
        remote(
          "/rest/v1/rpc/chat_profiles",
          "POST",
          {
            service_id: id,
            conversation:
              profile.role === "trabajador" ? "trabajador" : "administrador",
          },
          s.token,
        ),
      ]);
    if (!row || !contacts || (customer && row.customer_id !== profile.id))
      throw fail(404, "Servicio no disponible.");
    const { vehicle, ...request } = row;
    return {
      request,
      vehicle,
      contacts,
      activity,
      progress,
      customer:
        participants.find((person) => person.id === row.customer_id) ?? null,
    };
  }
  if (path === "/api/staff") {
    if (profile.role !== "administrador")
      throw fail(403, "Acceso no permitido.");
    if (req.method === "GET")
      return remote("/rest/v1/rpc/pending_workers", "POST", {}, s.token);
    if (req.method === "POST") {
      const result = await remote(
        "/rest/v1/rpc/add_worker",
        "POST",
        { worker_email: validateEmail(input) },
        s.token,
      );
      if (result === "administrador")
        throw fail(409, "Ese correo corresponde a administración.");
      return { status: result };
    }
  }
  if (path === "/api/directory") {
    if (profile.role !== "administrador")
      throw fail(403, "Acceso no permitido.");
    if (req.method === "GET")
      return remote(
        "/rest/v1/repair_directory?order=make.asc,model.asc",
        "GET",
        undefined,
        s.token,
      );
    if (req.method === "POST") {
      if (Object.hasOwn(input, "remove")) {
        if (typeof input.remove !== "string" || !UUID.test(input.remove))
          throw fail(400, "Vehículo de directorio no válido.");
        return remote(
          "/rest/v1/repair_directory?id=eq." + input.remove,
          "DELETE",
          undefined,
          s.token,
        );
      }
      try {
        return await remote(
          "/rest/v1/repair_directory",
          "POST",
          validateDirectory(input),
          s.token,
        );
      } catch (e) {
        if (e.code === "23505")
          throw fail(409, "Ese modelo ya aparece en el directorio.");
        throw e;
      }
    }
  }
  if (path === "/api/profile" && ["GET", "POST"].includes(req.method)) {
    const row = "/rest/v1/profile_avatars?profile_id=eq." + profile.id;
    if (req.method === "GET") {
      const [avatar] = await remote(
        row + "&select=updated_at",
        "GET",
        undefined,
        s.token,
      );
      return { avatar_version: avatar?.updated_at ?? null };
    }
    if (input.remove === true) {
      await remote(row, "DELETE", undefined, s.token, "return=minimal");
      return { avatar_version: null };
    }
    const { validatePhoto } = await import("./photo-input.mjs");
    const bytes = validatePhoto(input.photo);
    if (bytes.length > 250_000)
      throw fail(400, "Elige una foto de perfil más pequeña.");
    const { default: jpeg } = await import("jpeg-js");
    let clean;
    try {
      const image = jpeg.decode(bytes, {
        useTArray: true,
        maxResolutionInMP: 1,
        maxMemoryUsageInMB: 24,
        tolerantDecoding: false,
      });
      if (image.width > 512 || image.height > 512) throw Error();
      clean = jpeg.encode(image, 83).data.toString("base64");
    } catch {
      throw fail(400, "No se pudo leer la foto de perfil.");
    }
    const [avatar] = await remote(
      "/rest/v1/profile_avatars?on_conflict=profile_id&select=updated_at",
      "POST",
      {
        jpeg_base64: clean,
        updated_at: new Date().toISOString(),
      },
      s.token,
      "resolution=merge-duplicates,return=representation,missing=default",
    );
    return { avatar_version: avatar.updated_at };
  }
  if (path === "/api/avatar" && req.method === "GET") {
    const parameters = new URL(req.url, origin).searchParams;
    let picture;
    if (parameters.has("id")) {
      const person = parameters.get("id");
      if (!UUID.test(person)) throw fail(404, "Foto de perfil no disponible.");
      const thread = validateThread(Object.fromEntries(parameters));
      picture = await remote(
        "/rest/v1/rpc/chat_avatar",
        "POST",
        {
          service_id: thread.request_id,
          conversation: thread.channel,
          person,
        },
        s.token,
      );
    } else {
      const [own] = await remote(
        "/rest/v1/profile_avatars?select=jpeg_base64&profile_id=eq." +
          profile.id,
        "GET",
        undefined,
        s.token,
      );
      picture = own?.jpeg_base64;
    }
    if (!picture) throw fail(404, "Foto de perfil no disponible.");
    res.setHeader("Content-Type", "image/jpeg");
    res.end(Buffer.from(picture, "base64"));
    return;
  }
  if (path === "/api/messages" && ["GET", "POST"].includes(req.method)) {
    const hasPhoto = req.method === "POST" && Object.hasOwn(input, "photo");
    const thread =
      req.method === "GET"
        ? validateThread(
            Object.fromEntries(new URL(req.url, origin).searchParams),
          )
        : validateMessage(input, hasPhoto);
    if (profile.role !== "cliente" && profile.role !== thread.channel)
      throw fail(403, "Esa conversación corresponde a otro perfil.");
    const selection = "select=id,sender_id,content,created_at,photo_state";
    const unavailableThread = () =>
      fail(
        404,
        "Esta conversación ya no está disponible.",
        "thread_unavailable",
      );
    const readThread = () =>
      remote(
        "/rest/v1/service_requests?select=id,assigned_worker&id=eq." +
          thread.request_id,
        "GET",
        undefined,
        s.token,
      );
    if (req.method === "POST") {
      if (hasPhoto || thread.channel === "trabajador") {
        const [request] = await readThread();
        if (!request) throw unavailableThread();
        if (thread.channel === "trabajador" && !request.assigned_worker)
          throw fail(
            409,
            "El taller aún no asigna un trabajador a este servicio.",
          );
      }
      if (hasPhoto) {
        const { validatePhoto } = await import("./photo-input.mjs");
        const photo = validatePhoto(input.photo);
        const approvalKey = photoApprovalKey();
        limit(req);
        const entry = await remote(
          "/rest/v1/rpc/start_message_photo",
          "POST",
          {
            approval_key: approvalKey,
            service_id: thread.request_id,
            conversation: thread.channel,
            caption: thread.content,
          },
          s.token,
        ).catch(async (error) => {
          if (error.code !== "42501") throw error;
          const [request] = await readThread();
          if (!request) throw unavailableThread();
          if (thread.channel === "trabajador" && !request.assigned_worker)
            throw fail(
              409,
              "El taller aún no asigna un trabajador a este servicio.",
            );
          throw fail(
            503,
            "La revisión de fotos no está disponible por ahora. Tu foto todavía no se ha enviado.",
          );
        });
        const job = "message:" + entry.id;
        let photo_state;
        if (process.env.VERCEL) {
          photo_state = await dispatchPhoto(job, photo, s.token, approvalKey, thread.request_id);
          if (photo_state === "pendiente") res.statusCode = 202;
        } else {
          const { approveVehiclePhoto } = await import("./vehicle-photo.mjs");
          let approved;
          try {
            approved = await approveVehiclePhoto(photo);
            photo_state = "aprobada";
          } catch (e) {
            photo_state =
              e.status === 400 || e.status === 422 ? "rechazada" : "fallida";
          }
          await finishPhotoJob(job, s.token, photo_state, approved, thread.request_id);
        }
        return [{ ...entry, photo_state }];
      }
      const rows = await remote(
        "/rest/v1/service_messages?" + selection,
        "POST",
        thread,
        s.token,
      ).catch(async (error) => {
        if (error.code === "42501" || error.code === "23503") {
          const [request] = await readThread();
          if (!request) throw unavailableThread();
        }
        throw error;
      });
      await scheduleServiceEmails(url, origin, thread.request_id);
      return rows;
    }
    const includePeople =
      new URL(req.url, origin).searchParams.get("people") === "1";
    const [[request], messages, people] = await Promise.all([
      readThread(),
      remote(
        "/rest/v1/service_messages?" +
          selection +
          "&request_id=eq." +
          thread.request_id +
          "&channel=eq." +
          thread.channel +
          "&order=id.desc&limit=100",
        "GET",
        undefined,
        s.token,
      ),
      includePeople
        ? remote(
            "/rest/v1/rpc/chat_profiles",
            "POST",
            {
              service_id: thread.request_id,
              conversation: thread.channel,
            },
            s.token,
          )
        : null,
    ]);
    if (!request) throw unavailableThread();
    const ordered = messages.reverse();
    return includePeople ? { messages: ordered, people } : ordered;
  }
  if (path === "/api/message-photo" && req.method === "GET") {
    const id = new URL(req.url, origin).searchParams.get("id");
    if (
      !id ||
      !/^[1-9][0-9]{0,15}$/.test(id) ||
      !Number.isSafeInteger(Number(id))
    )
      throw fail(400, "Foto no válida.");
    const [photo] = await remote(
      "/rest/v1/service_message_photos?select=jpeg_base64&message_id=eq." + id,
      "GET",
      undefined,
      s.token,
    );
    if (!photo) throw fail(404, "Foto no disponible.");
    res.setHeader("Content-Type", "image/jpeg");
    res.end(Buffer.from(photo.jpeg_base64, "base64"));
    return;
  }
  if (path === "/api/person-role" && req.method === "POST") {
    if (profile.role !== "administrador")
      throw fail(403, "Acceso no permitido.");
    if (!UUID.test(input.id) || !["cliente", "trabajador"].includes(input.role))
      throw fail(400, "Perfil no válido.");
    const rows = await remote(
      "/rest/v1/profiles?id=eq." + input.id,
      "PATCH",
      { role: input.role },
      s.token,
    );
    if (!rows.length) throw fail(403, "No se puede cambiar ese perfil.");
    return rows;
  }
  if (path === "/api/records" && req.method === "GET") {
    const [vehicles, requests, people, customers] = await Promise.all([
      remote(
        "/rest/v1/vehicles?select=id,make,model,plate,customer_id&order=created_at.desc",
        "GET",
        undefined,
        s.token,
      ),
      remote(
        "/rest/v1/service_requests?select=id,service,description,status,customer_id,assigned_worker,created_at,vehicle_id,has_photo,photo_state&order=created_at.desc",
        "GET",
        undefined,
        s.token,
      ),
      profile.role === "administrador"
        ? remote(
            "/rest/v1/profiles?select=id,full_name,role,created_at&order=created_at.desc",
            "GET",
            undefined,
            s.token,
          )
        : [],
      remote("/rest/v1/rpc/service_customer_profiles", "POST", {}, s.token),
    ]);
    return { vehicles, requests, people, customers };
  }
  if (path === "/api/vehicles" && req.method === "POST") {
    if (profile.role !== "cliente")
      throw fail(403, "Solo clientes pueden registrar sus vehículos.");
    const vehicle = validateVehicle(input);
    try {
      return await remote("/rest/v1/vehicles", "POST", vehicle, s.token);
    } catch (error) {
      if (error.code === "23505")
        throw fail(409, "Ya registraste un vehículo con esa placa.", "duplicate_plate");
      throw error;
    }
  }
  if (path === "/api/requests" && req.method === "POST") {
    if (profile.role !== "cliente")
      throw fail(403, "Solo clientes pueden solicitar un servicio.");
    const request = validateRequest(input);
    if (Object.hasOwn(input, "photo")) {
      const { validatePhoto } = await import("./photo-input.mjs");
      const photo = validatePhoto(input.photo);
      const approvalKey = photoApprovalKey();
      limit(req);
      if (process.env.VERCEL) {
        const id = await remote(
          "/rest/v1/rpc/start_photo_job",
          "POST",
          {
            approval_key: approvalKey,
            vehicle: request.vehicle_id,
            service_name: request.service,
            details: request.description,
          },
          s.token,
        );
        const photo_state = await dispatchPhoto(
          id,
          photo,
          s.token,
          approvalKey,
        );
        if (photo_state === "pendiente") res.statusCode = 202;
        return { id, photo_state };
      }
      const [vehicle] = await remote(
        "/rest/v1/vehicles?select=id&id=eq." + request.vehicle_id,
        "GET",
        undefined,
        s.token,
      );
      if (!vehicle) throw fail(404, "Vehículo no disponible.");
      const { approveVehiclePhoto } = await import("./vehicle-photo.mjs");
      const approvedPhoto = await approveVehiclePhoto(photo);
      return remote(
        "/rest/v1/rpc/save_detected_photo",
        "POST",
        {
          approval_key: approvalKey,
          vehicle: request.vehicle_id,
          service_name: request.service,
          details: request.description,
          jpeg: approvedPhoto,
        },
        s.token,
      );
    }
    return await remote("/rest/v1/service_requests", "POST", request, s.token);
  }
  if (path === "/api/photo" && req.method === "GET") {
    const requestId = new URL(req.url, origin).searchParams.get("id");
    if (!requestId || !UUID.test(requestId))
      throw fail(400, "Servicio no válido.");
    const [photo] = await remote(
      "/rest/v1/service_photos?select=jpeg_base64&request_id=eq." + requestId,
      "GET",
      undefined,
      s.token,
    );
    if (!photo) throw fail(404, "Foto no disponible.");
    res.setHeader("Content-Type", "image/jpeg");
    res.end(Buffer.from(photo.jpeg_base64, "base64"));
    return;
  }
  if (path === "/api/request-status" && req.method === "POST") {
    if (!["trabajador", "administrador"].includes(profile.role))
      throw fail(403, "Acceso no permitido.");
    if (typeof input.id !== "string" || !UUID.test(input.id))
      throw fail(400, "Servicio no válido.");
    const change = {};
    if (Object.hasOwn(input, "status")) {
      if (
        !["recibida", "diagnostico", "reparacion", "listo"].includes(
          input.status,
        )
      )
        throw fail(400, "Estado no válido.");
      change.status = input.status;
    }
    if (Object.hasOwn(input, "assigned_worker")) {
      if (profile.role !== "administrador")
        throw fail(403, "Acceso no permitido.");
      if (
        input.assigned_worker !== null &&
        (typeof input.assigned_worker !== "string" ||
          !UUID.test(input.assigned_worker))
      )
        throw fail(400, "Trabajador no válido.");
      change.assigned_worker = input.assigned_worker;
    }
    if (!Object.keys(change).length)
      throw fail(400, "Selecciona un cambio para el servicio.");
    const rows = await remote(
      "/rest/v1/service_requests?id=eq." + input.id,
      "PATCH",
      change,
      s.token,
    );
    if (!rows.length) throw fail(404, "Solicitud no disponible.");
    if (change.status) await scheduleServiceEmails(url, origin, input.id);
    return rows;
  }
  throw fail(404, "Ruta no disponible.");
}

function photoApprovalKey() {
  const approvalKey = process.env.PHOTO_APPROVAL_KEY;
  if (!approvalKey)
    throw fail(
      503,
      "La revisión de fotos no está disponible. Puedes continuar sin adjuntar una.",
    );
  return approvalKey;
}

export function drainServiceEmails(requestId) {
  return sendPendingStageEmails(url, origin, requestId);
}

async function dispatchPhoto(id, photo, token, approvalKey, requestId) {
  try {
    const { send } = await import("@vercel/queue");
    await send(photoTopic, { ...sealPhotoJob(id, photo, token, approvalKey), requestId }, {
      idempotencyKey: id,
      retentionSeconds: 3600,
    });
    return "pendiente";
  } catch {
    try {
      await finishPhotoJob(id, token, "fallida");
    } catch {
      console.error("No fue posible cerrar la revisión de foto.");
    }
    return "fallida";
  }
}

export async function finishPhotoJob(id, token, result, jpeg = null, requestId) {
  const chat = id.startsWith("message:");
  await remote(
    "/rest/v1/rpc/" + (chat ? "finish_message_photo" : "finish_photo_job"),
    "POST",
    {
      approval_key: process.env.PHOTO_APPROVAL_KEY,
      ...(chat ? { message: id.slice("message:".length) } : { request: id }),
      result,
      jpeg,
    },
    token,
  );
  if (chat && result === "aprobada" && UUID.test(requestId || ""))
    await scheduleServiceEmails(url, origin, requestId);
}

const compressBrotli = promisify(brotliCompress);
function acceptsBrotli(header = "") {
  return header.split(",").some((part) => {
    const [coding, ...parameters] = part.toLowerCase().trim().split(";");
    const quality = parameters.find((parameter) => /^\s*q\s*=/.test(parameter));
    return (
      coding.trim() === "br" &&
      (quality === undefined || Number(quality.split("=")[1]) > 0)
    );
  });
}

export async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  let path;
  try {
    path = new URL(req.url, origin).pathname;
    const data = await api(req, res, path);
    if (res.writableEnded) return;
    res.setHeader("Content-Type", "application/json");
    const payload = JSON.stringify(data);
    if (Buffer.byteLength(payload) >= 1024) {
      res.setHeader("Vary", "Accept-Encoding");
      if (acceptsBrotli(req.headers["accept-encoding"])) {
        const compressed = await compressBrotli(payload, {
          params: { [zlib.BROTLI_PARAM_QUALITY]: 4 },
        });
        res.setHeader("Content-Encoding", "br");
        res.end(compressed);
        return;
      }
    }
    res.end(payload);
  } catch (e) {
    res.statusCode = e.status || 500;
    if ([401, 403, 429].includes(res.statusCode) || res.statusCode >= 500) {
      console.warn(
        JSON.stringify({
          event: "workshop_api_rejected",
          area: [
            "/api/login",
            "/api/register",
            "/api/operations",
            "/api/request-status",
            "/api/service-detail",
          ].includes(path)
            ? path.slice(5)
            : "other",
          status: res.statusCode,
        }),
      );
    }
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error: e.status ? e.message : "No se pudo conectar. Intenta de nuevo.",
        code: e.code,
      }),
    );
  }
}
