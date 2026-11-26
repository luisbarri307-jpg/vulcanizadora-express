import {
  validateVehicle,
  validateRequest,
  validateAccount,
  validateLogin,
  UUID,
} from "../src/validation.mjs";
const url = "https://tzgnunvnwducgzhdckdk.supabase.co";
const key = "sb_publishable_i98gG9LBPjwIG5O8mhYCxw_swM4XKbw";
const port = Number(process.env.PORT || 5190);
const origin = process.env.APP_ORIGIN || "http://127.0.0.1:" + port;
const rates = new Map();
const fail = (status, message, code) =>
  Object.assign(new Error(message), { status, code });
const cookie = (id, age = 3600) =>
  "te_session=" +
  id +
  "; HttpOnly; SameSite=Lax; Path=/; Max-Age=" +
  age +
  (origin.startsWith("https:") ? "; Secure" : "");
const sid = (req) =>
  req.headers.cookie
    ?.split("; ")
    .find((v) => v.startsWith("te_session="))
    ?.slice(11);
async function remote(path, method = "GET", body, token) {
  const r = await fetch(url + path, {
    method,
    headers: {
      apikey: key,
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      Prefer: "return=representation",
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
        "El envío de confirmaciones aún necesita configurar el correo del taller. Tu cuenta no está activada.",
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
async function body(req) {
  if (req.body !== undefined) {
    if (Buffer.byteLength(JSON.stringify(req.body)) > 16384)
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
    if (n > 16384) throw fail(413, "Formulario demasiado grande.");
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
async function identity(req) {
  const token = sid(req);
  if (!token || token.length > 4096 || !/^[A-Za-z0-9_.-]+$/.test(token))
    throw fail(401, "Inicia sesión para continuar.");
  const s = { token };
  const user = await remote("/auth/v1/user", "GET", undefined, s.token);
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
  const requestOrigin = req.headers.origin;
  const forwardedHost =
    String(req.headers["x-forwarded-host"] || req.headers.host || "").split(
      ",",
    )[0];
  const deployedOrigin =
    process.env.VERCEL && forwardedHost
      ? "https://" + forwardedHost
      : null;
  if (
    req.method !== "GET" &&
    requestOrigin !== origin &&
    requestOrigin !== deployedOrigin
  )
    throw fail(403, "Origen de solicitud no permitido.");
  const input = req.method === "GET" ? {} : await body(req);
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
    const t = await remote("/auth/v1/token?grant_type=password", "POST", {
      email: credentials.email,
      password: credentials.password,
    });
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
    const [vehicles, requests, people] = await Promise.all([
      remote(
        "/rest/v1/vehicles?select=*&order=created_at.desc",
        "GET",
        undefined,
        s.token,
      ),
      remote(
        "/rest/v1/service_requests?select=*&order=created_at.desc",
        "GET",
        undefined,
        s.token,
      ),
      profile.role === "administrador"
        ? remote(
            "/rest/v1/profiles?select=*&order=created_at.desc",
            "GET",
            undefined,
            s.token,
          )
        : [],
    ]);
    return { vehicles, requests, people };
  }
  if (path === "/api/vehicles" && req.method === "POST") {
    if (profile.role !== "cliente")
      throw fail(403, "Solo clientes pueden registrar sus vehículos.");
    return await remote(
      "/rest/v1/vehicles",
      "POST",
      validateVehicle(input),
      s.token,
    );
  }
  if (path === "/api/requests" && req.method === "POST") {
    if (profile.role !== "cliente")
      throw fail(403, "Solo clientes pueden solicitar un servicio.");
    return await remote(
      "/rest/v1/service_requests",
      "POST",
      validateRequest(input),
      s.token,
    );
  }
  if (path === "/api/request-status" && req.method === "POST") {
    if (!["trabajador", "administrador"].includes(profile.role))
      throw fail(403, "Acceso no permitido.");
    if (
      !UUID.test(input.id) ||
      !["recibida", "diagnostico", "reparacion", "listo"].includes(input.status)
    )
      throw fail(400, "Estado no válido.");
    const change = { status: input.status };
    if (
      profile.role === "administrador" &&
      Object.hasOwn(input, "assigned_worker")
    ) {
      if (input.assigned_worker !== null && !UUID.test(input.assigned_worker))
        throw fail(400, "Trabajador no válido.");
      change.assigned_worker = input.assigned_worker;
    }
    const rows = await remote(
      "/rest/v1/service_requests?id=eq." + input.id,
      "PATCH",
      change,
      s.token,
    );
    if (!rows.length) throw fail(404, "Solicitud no disponible.");
    return rows;
  }
  throw fail(404, "Ruta no disponible.");
}

export async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  try {
    const path = new URL(req.url, origin).pathname;
    const data = await api(req, res, path);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(data));
  } catch (e) {
    res.statusCode = e.status || 500;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error: e.status ? e.message : "No se pudo conectar. Intenta de nuevo.",
        code: e.code,
      }),
    );
  }
}
