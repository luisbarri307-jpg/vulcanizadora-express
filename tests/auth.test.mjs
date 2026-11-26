import test from "node:test";
import assert from "node:assert/strict";
import { handler } from "../lib/workshop.mjs";
import { validateLogin } from "../src/validation.mjs";
const origin = "http://127.0.0.1:5190";
async function call(path, body, token) {
  const headers = {};
  let result;
  const req = {
    url: "/api/" + path,
    method: "POST",
    body,
    headers: { origin, ...(token ? { cookie: "te_session=" + token } : {}) },
    socket: { remoteAddress: "test-" + Math.random() },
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
    new Response(
      JSON.stringify({ code: "over_request_rate_limit" }),
      { status: 429 },
    );
  const result = await call("login", {
    email: "person@example.com",
    password: "test",
    role: "cliente",
  });
  assert.equal(result.status, 429);
  assert.match(result.result.error, /Intenta iniciar sesión/);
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
