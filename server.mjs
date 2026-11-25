import http from "node:http";
import { randomBytes } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validateVehicle, validateRequest } from "./src/validation.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const url = "https://tzgnunvnwducgzhdckdk.supabase.co";
const key = "sb_publishable_i98gG9LBPjwIG5O8mhYCxw_swM4XKbw";
const port = Number(process.env.PORT || 5190);
const origin = process.env.APP_ORIGIN || "http://127.0.0.1:" + port;
const sessions = new Map(),
  rates = new Map();
const fail = (status, message) => Object.assign(new Error(message), { status });
const cookie = (id, age = 28800) =>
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
      invalid_credentials: "Correo o contraseña incorrectos.",
      email_not_confirmed: "Confirma tu correo antes de entrar.",
      over_email_send_rate_limit:
        "Espera unos minutos antes de solicitar otro correo.",
      email_address_not_authorized:
        "El envío de confirmaciones aún necesita configurar el correo del taller. Tu cuenta no está activada.",
      user_already_exists: "Ya existe una cuenta con este correo.",
    };
    throw fail(
      r.status >= 500 ? 502 : r.status,
      messages[code] ||
        "No se pudo completar la operación. Revisa los datos e inténtalo de nuevo.",
    );
  }
  return data;
}
async function body(req) {
  let chunks = [],
    n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > 16384) throw fail(413, "Formulario demasiado grande.");
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || "{}");
  } catch {
    throw fail(400, "Formulario no válido.");
  }
}
function limit(req) {
  const ip = req.socket.remoteAddress;
  const now = Date.now();
  let x = rates.get(ip);
  if (!x || now > x.until) {
    x = { n: 0, until: now + 600000 };
    rates.set(ip, x);
  }
  if (++x.n > 20) throw fail(429, "Demasiados intentos. Espera 10 minutos.");
}
async function identity(req) {
  const s = sessions.get(sid(req));
  if (!s || s.deadline < Date.now())
    throw fail(401, "Inicia sesión para continuar.");
  if (s.expires < Date.now() + 30000) {
    if (!s.refreshing)
      s.refreshing = remote("/auth/v1/token?grant_type=refresh_token", "POST", {
        refresh_token: s.refresh,
      })
        .then((t) => {
          s.token = t.access_token;
          s.refresh = t.refresh_token;
          s.expires = Date.now() + t.expires_in * 1000;
        })
        .finally(() => {
          s.refreshing = null;
        });
    await s.refreshing;
  }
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
  const id = randomBytes(32).toString("hex");
  sessions.set(id, {
    token: t.access_token,
    refresh: t.refresh_token,
    expires: Date.now() + t.expires_in * 1000,
    deadline: Date.now() + 28800000,
  });
  res.setHeader("Set-Cookie", cookie(id));
}
const timer = setInterval(() => {
  for (const [k, v] of sessions)
    if (v.deadline < Date.now()) sessions.delete(k);
  for (const [k, v] of rates) if (v.until < Date.now()) rates.delete(k);
}, 60000);
timer.unref();
async function api(req, res, path) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.headers.origin !== origin)
    throw fail(403, "Origen de solicitud no permitido.");
  const input = req.method === "GET" ? {} : await body(req);
  if (path === "/api/register" && req.method === "POST") {
    limit(req);
    if (
      typeof input.email !== "string" ||
      !/^\S+@\S+\.\S+$/.test(input.email) ||
      input.email.length > 254 ||
      typeof input.password !== "string" ||
      input.password.length < 12 ||
      input.password.length > 128 ||
      typeof input.full_name !== "string" ||
      !input.full_name.trim() ||
      input.full_name.length > 100
    )
      throw fail(
        400,
        "Completa tu nombre, correo y una contraseña de 12 caracteres o más.",
      );
    const t = await remote("/auth/v1/signup", "POST", {
      email: input.email.trim(),
      password: input.password,
      data: { full_name: input.full_name.trim() },
    });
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
    limit(req);
    if (
      typeof input.email !== "string" ||
      typeof input.password !== "string" ||
      input.email.length > 254 ||
      input.password.length > 128
    )
      throw fail(400, "Escribe tu correo y contraseña.");
    const t = await remote("/auth/v1/token?grant_type=password", "POST", {
      email: input.email,
      password: input.password,
    });
    const [p] = await remote(
      "/rest/v1/profiles?id=eq." + t.user.id + "&select=role",
      "GET",
      undefined,
      t.access_token,
    );
    if (input.role !== p?.role)
      throw fail(
        403,
        "Esta cuenta no tiene acceso a ese apartado. Selecciona tu perfil correcto.",
      );
    establish(res, t);
    return { ok: true };
  }
  if (path === "/api/logout" && req.method === "POST") {
    const id = sid(req),
      s = sessions.get(id);
    sessions.delete(id);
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
    if (
      !/^[0-9a-f-]{36}$/i.test(input.id) ||
      !["cliente", "trabajador"].includes(input.role)
    )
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
      !/^[0-9a-f-]{36}$/i.test(input.id) ||
      !["recibida", "diagnostico", "reparacion", "listo"].includes(input.status)
    )
      throw fail(400, "Estado no válido.");
    const change = { status: input.status };
    if (
      profile.role === "administrador" &&
      Object.hasOwn(input, "assigned_worker")
    ) {
      if (
        input.assigned_worker !== null &&
        !/^[0-9a-f-]{36}$/i.test(input.assigned_worker)
      )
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
const dev = process.argv.includes("--dev");
const vite = dev
  ? await (
      await import("vite")
    ).createServer({ root, server: { middlewareMode: true } })
  : null;
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".glb": "model/gltf-binary",
  ".woff2": "font/woff2",
};
http
  .createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    const path = new URL(req.url, origin).pathname;
    if (path.startsWith("/api/")) {
      try {
        const data = await api(req, res, path);
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(data));
      } catch (e) {
        res.statusCode = e.status || 500;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            error: e.status
              ? e.message
              : "No se pudo conectar. Intenta de nuevo.",
          }),
        );
      }
      return;
    }
    if (vite) {
      vite.middlewares(req, res);
      return;
    }
    try {
      const base = resolve(root, "dist");
      const file = resolve(
        base,
        "." + decodeURIComponent(path === "/" ? "/index.html" : path),
      );
      if (!file.startsWith(base + sep)) throw Error();
      if (!(await stat(file)).isFile()) throw Error();
      res.setHeader(
        "Content-Type",
        mime[extname(file)] || "application/octet-stream",
      );
      res.end(await readFile(file));
    } catch {
      res.statusCode = 404;
      res.end("No encontrado");
    }
  })
  .listen(port, "127.0.0.1", () => console.log("Taller Express: " + origin));
