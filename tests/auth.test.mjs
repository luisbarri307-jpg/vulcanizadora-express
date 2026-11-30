import test from "node:test";
import assert from "node:assert/strict";
import { handler } from "../lib/workshop.mjs";
import { validateLogin } from "../src/validation.mjs";
import { googleReturnUrl } from "../src/google-return.mjs";
const origin = "http://127.0.0.1:5190";
async function googleCallback(query, verifier) {
  const headers = {};
  const res = {
    statusCode: 200,
    writableEnded: false,
    setHeader(key, value) {
      headers[key] = value;
    },
    end() {
      this.writableEnded = true;
    },
  };
  await handler(
    {
      method: "GET",
      url: "/api/google?" + query,
      headers: { cookie: verifier ? "te_google=" + verifier : "" },
    },
    res,
  );
  return { status: res.statusCode, headers };
}

test("Google muestra credenciales rechazadas sin reflejar los detalles del proveedor", async () => {
  const { status, headers } = await googleCallback(
    "error=unexpected_failure&error_description=exchange+failed%3A+invalid_client",
    "a".repeat(43),
  );
  assert.equal(status, 303);
  assert.equal(headers.Location, "/?google=configuracion#acceso/cliente");
  assert.match(headers["Set-Cookie"], /te_google=;.*Max-Age=0/);
});

test("Google abre solo el perfil elegido y descarta la nueva sesión si no coincide", async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  const code = "11111111-1111-4111-8111-111111111111";
  const verifier = "a".repeat(43);
  const calls = [];
  let profile = "cliente";
  globalThis.fetch = async (url, options) => {
    calls.push(url);
    if (url.includes("/profiles?")) return Response.json([{ role: profile }]);
    if (url.endsWith("/logout?scope=local")) {
      assert.equal(options.headers.Authorization, "Bearer test.session.token");
      return new Response(null, { status: 204 });
    }
    assert.match(url, /grant_type=pkce/);
    assert.deepEqual(JSON.parse(options.body), {
      auth_code: code,
      code_verifier: verifier,
    });
    return Response.json({
      access_token: "test.session.token",
      expires_in: 3600,
      user: { id: code },
    });
  };
  const missing = await googleCallback("code=" + code);
  assert.equal(missing.headers.Location, "/?google=expirado#acceso/cliente");
  assert.equal(calls.length, 0);
  const wrongRole = await googleCallback(
    "code=" + code,
    verifier + ".administrador",
  );
  assert.equal(
    wrongRole.headers.Location,
    "/?google=perfil#acceso/administrador",
  );
  assert.equal(typeof wrongRole.headers["Set-Cookie"], "string");
  assert.match(calls.at(-1), /logout\?scope=local$/);
  const ok = await googleCallback("code=" + code, verifier + ".cliente");
  assert.equal(ok.headers.Location, "/#mi-taller");
  assert.match(
    ok.headers["Set-Cookie"][1],
    /te_session=test.session.token; HttpOnly; SameSite=Lax/,
  );
  profile = "administrador";
  const wrongOnPhone = await googleCallback(
    "code=" + code,
    verifier + ".cliente",
  );
  assert.equal(wrongOnPhone.headers.Location, "/?google=perfil#acceso/cliente");
  assert.equal(typeof wrongOnPhone.headers["Set-Cookie"], "string");
  assert.equal(
    (await googleCallback("code=" + code, verifier + ".administrador")).headers
      .Location,
    "/#mi-taller",
  );
});

test("Google solicita elegir cuenta y guarda el perfil en el flujo PKCE", async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async () => Response.json({ external: { google: true } });
  assert.equal((await call("google", { role: "owner" })).status, 400);
  const start = await call("google", { role: "trabajador" });
  assert.equal(start.status, 200);
  assert.match(
    start.headers["Set-Cookie"],
    /^te_google=[\w-]{43}\.trabajador; HttpOnly/,
  );
  assert.equal(
    new URL(start.result.url).searchParams.get("prompt"),
    "select_account",
  );
});

test("Google continúa el retorno a la portada con un código válido o un aviso sin detalles sensibles", () => {
  const code = "11111111-1111-4111-8111-111111111111";
  assert.equal(
    googleReturnUrl("?code=" + code, "#acceso/cliente"),
    "/api/google?code=" + code,
  );
  assert.equal(
    googleReturnUrl(
      "",
      "#error=unexpected_failure&error_description=invalid_client",
    ),
    "/api/google?reason=configuracion",
  );
  assert.equal(
    googleReturnUrl("?google=configuracion", "#acceso/cliente"),
    null,
  );
  assert.equal(googleReturnUrl("?code=other", "#acceso/cliente"), null);
});
async function call(path, body, token, address = "test-" + Math.random()) {
  const headers = {};
  let result;
  const req = {
    url: "/api/" + path,
    method: body === undefined ? "GET" : "POST",
    body,
    headers: { origin, ...(token ? { cookie: "te_session=" + token } : {}) },
    socket: { remoteAddress: address },
  };
  const res = {
    statusCode: 200,
    setHeader(k, v) {
      headers[k] = v;
    },
    end(v) {
      result = JSON.parse(v);
    },
  };
  await handler(req, res);
  return { status: res.statusCode, headers, result };
}
test("acceso normaliza correo, conserva contraseña y rechaza perfiles inventados", () => {
  assert.deepEqual(
    validateLogin({
      email: " CLIENTE@EXAMPLE.COM ",
      password: "  exact pass  ",
      role: "cliente",
    }),
    {
      email: "cliente@example.com",
      password: "  exact pass  ",
      role: "cliente",
    },
  );
  for (const role of ["admin", "owner", "", null])
    assert.throws(() =>
      validateLogin({ email: "a@example.com", password: "test", role }),
    );
  assert.throws(() =>
    validateLogin({ email: "a@example.com", password: "   ", role: "cliente" }),
  );
});

test("un cliente autenticado recibe una denegación del panel administrativo", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: "fixture" });
    assert.match(url, /\/profiles\?/);
    return Response.json([{ id: "fixture", role: "cliente" }]);
  });
  assert.equal(
    (await call("operations", undefined, "fixture.jwt")).status,
    403,
  );
  assert.equal((await call("operations", undefined)).status, 401);
});
test("el registro de vehículos valida la placa y aplica los permisos de los tres perfiles", async (t) => {
  let role = "cliente";
  let inserts = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: "fixture" });
    if (url.includes("/profiles?")) return Response.json([{ id: "fixture", role }]);
    assert.match(url, /\/vehicles$/);
    assert.deepEqual(JSON.parse(options.body), { make: "Nissan", model: "Versa", plate: "ABC123" });
    inserts++;
    return inserts === 1 ? Response.json([{ id: "vehicle" }]) : Response.json({ code: "23505" }, { status: 409 });
  });
  const payload = { make: "Nissan", model: "Versa", plate: "abc-123" };
  const submit = (data) => call("vehicles", data, "fixture.jwt");
  assert.equal((await submit({ ...payload, plate: "123456" })).status, 400);
  assert.equal((await submit(payload)).status, 200);
  assert.equal((await submit(payload)).result.code, "duplicate_plate");
  for (role of ["trabajador", "administrador"]) {
    assert.equal((await submit(payload)).status, 403);
  }
  assert.equal(inserts, 2);
});
test("los tres roles entran solo en su apartado; cruce de roles revoca sesión nueva", async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  for (const role of ["cliente", "trabajador", "administrador"]) {
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push({ url, body: options.body });
      const data = url.includes("/token?")
        ? {
            access_token: "temporary.jwt.token",
            expires_in: 3600,
            user: { id: "test-id" },
          }
        : url.includes("/profiles?")
          ? [{ role }]
          : {};
      return new Response(JSON.stringify(data), { status: 200 });
    };
    const ok = await call("login", {
      email: " PERSON@EXAMPLE.COM ",
      password: "test",
      role,
    });
    assert.equal(ok.status, 200);
    assert.match(ok.headers["Set-Cookie"], /HttpOnly; SameSite=Lax/);
    assert.equal(JSON.parse(calls[0].body).email, "person@example.com");
    const bad = await call("login", {
      email: "person@example.com",
      password: "test",
      role: role === "cliente" ? "administrador" : "cliente",
    });
    assert.equal(bad.status, 403);
    assert.equal(bad.headers["Set-Cookie"], undefined);
    assert.ok(calls.some((c) => c.url.endsWith("/auth/v1/logout")));
  }
});
test("JSON inválido devuelve 400, sin error interno", async () => {
  const result = await call("login", "{");
  assert.equal(result.status, 400);
});
test("el inicio de sesión no queda bloqueado por el contador local", async (t) => {
  const original = globalThis.fetch;
  t.after(() => (globalThis.fetch = original));
  globalThis.fetch = async (url) =>
    new Response(
      JSON.stringify(
        url.includes("/token?")
          ? {
              access_token: "temporary.jwt.token",
              expires_in: 3600,
              user: { id: "test-id" },
            }
          : [{ role: "cliente" }],
      ),
      { status: 200 },
    );
  for (let i = 0; i < 25; i++) {
    const result = await call("login", {
      email: "person@example.com",
      password: "test",
      role: "cliente",
    });
    assert.equal(result.status, 200);
  }
});
test("los límites temporales indican iniciar sesión sin esperar", async (t) => {
  const original = globalThis.fetch;
  t.after(() => (globalThis.fetch = original));
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ code: "over_request_rate_limit" }), {
      status: 429,
    });
  const result = await call("login", {
    email: "person@example.com",
    password: "test",
    role: "cliente",
  });
  assert.equal(result.status, 429);
  assert.match(result.result.error, /Intenta iniciar sesión/);
});

test("los fallos repetidos de contraseña se limitan antes de consultar al proveedor", async (t) => {
  const original = globalThis.fetch;
  t.after(() => (globalThis.fetch = original));
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return Response.json(
      { error_code: "invalid_credentials" },
      { status: 400 },
    );
  };
  const input = {
    email: "intentos@example.com",
    password: "test",
    role: "cliente",
  };
  for (let i = 0; i < 10; i++)
    assert.equal(
      (await call("login", input, undefined, "local-rate-test")).status,
      400,
    );
  assert.equal(
    (await call("login", input, undefined, "local-rate-test")).status,
    429,
  );
  assert.equal(calls, 10);
});
test("varios registros consecutivos no usan un bloqueo local", async (t) => {
  const original = globalThis.fetch;
  t.after(() => (globalThis.fetch = original));
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        access_token: "temporary.jwt.token",
        expires_in: 3600,
        user: { id: "test-id" },
      }),
      { status: 200 },
    );
  for (let i = 0; i < 25; i++) {
    const result = await call("register", {
      first_name: "Cliente",
      last_name: "Prueba",
      email: `cliente${i}@example.com`,
      password: "StrongExample123",
    });
    assert.equal(result.status, 200);
  }
});
test("el rol del formulario no concede privilegios al cliente", async (t) => {
  const original = globalThis.fetch;
  t.after(() => (globalThis.fetch = original));
  globalThis.fetch = async (url) =>
    new Response(
      JSON.stringify(
        url.includes("/auth/v1/user")
          ? { id: "test-id" }
          : [{ id: "test-id", role: "cliente" }],
      ),
    );
  const result = await call(
    "person-role",
    { id: "11111111-1111-4111-8111-111111111111", role: "administrador" },
    "temporary.jwt.token",
  );
  assert.equal(result.status, 403);
});
