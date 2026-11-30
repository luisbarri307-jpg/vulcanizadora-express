import test from "node:test";
import assert from "node:assert/strict";
import { brotliDecompressSync } from "node:zlib";
import { inFlightRequests } from "../src/in-flight.mjs";
import { handler } from "../lib/workshop.mjs";
import { openPhotoJob, sealPhotoJob } from "../lib/photo-jobs.mjs";

test("GET simultáneos comparten una promesa y la siguiente lectura vuelve a consultar", async () => {
  const requests = inFlightRequests();
  let count = 0;
  const load = () => ++count;
  const first = requests.get("records", load);
  assert.equal(first, requests.get("records", load));
  assert.equal(await first, 1);
  assert.equal(await requests.get("records", load), 2);
});

test("invalidar lecturas no permite que una respuesta anterior quite la nueva del registro", async () => {
  const requests = inFlightRequests();
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  const old = requests.get("records", () => first.promise);
  requests.clear();
  const next = requests.get("records", () => second.promise);
  first.resolve("anterior");
  await old;
  assert.equal(
    requests.get("records", () => "duplicada"),
    next,
  );
  second.resolve("nueva");
  assert.equal(await next, "nueva");
});

test("la cola cifra la foto y la sesión y vincula el mensaje a su solicitud", () => {
  const key = "a".repeat(64);
  const token = "header.body.signature";
  const bytes = Buffer.from([255, 216, 255, 3, 255, 217]);
  const job = sealPhotoJob("solicitud", bytes, token, key);
  assert.ok(!JSON.stringify(job).includes(token));
  assert.deepEqual(openPhotoJob(job, key), { bytes, token });
  assert.throws(() => openPhotoJob({ ...job, id: "otro" }, key));
});

test("la API negocia Brotli y conserva respuestas privadas", async (t) => {
  const fetchOriginal = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = fetchOriginal;
  });
  const requests = [{ id: "solicitud", description: "Servicio ".repeat(250) }];
  globalThis.fetch = async (url) => {
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: "cliente" });
    if (url.includes("/profiles?"))
      return Response.json([{ id: "cliente", role: "cliente" }]);
    return Response.json(url.includes("/service_requests?") ? requests : []);
  };
  async function records(acceptEncoding) {
    const headers = {};
    let value;
    await handler(
      {
        method: "GET",
        url: "/api/records",
        headers: {
          cookie: "te_session=test.token",
          "accept-encoding": acceptEncoding,
        },
      },
      {
        setHeader: (name, val) => {
          headers[name] = val;
        },
        end: (val) => {
          value = val;
        },
      },
    );
    return { headers, value };
  }
  const plain = await records("gzip, br;q=0");
  assert.equal(plain.headers["Content-Encoding"], undefined);
  const compressed = await records("gzip, br");
  assert.equal(compressed.headers["Content-Encoding"], "br");
  assert.equal(compressed.headers["Cache-Control"], "no-store");
  assert.equal(compressed.headers.Vary, "Accept-Encoding");
  assert.equal(brotliDecompressSync(compressed.value).toString(), plain.value);
  assert.deepEqual(JSON.parse(plain.value).requests, requests);
});
