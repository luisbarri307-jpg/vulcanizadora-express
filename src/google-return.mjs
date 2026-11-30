import { UUID } from "./validation.mjs";

export function serviceEmailTarget(service, channel) {
  if (typeof service !== "string" || !UUID.test(service)) return "";
  const query = new URLSearchParams({ servicio: service });
  const chat = channel === "trabajador" || channel === "administrador";
  if (chat) query.set("canal", channel);
  return "/?" + query + "#mi-taller" + (chat ? "/mensajes" : "");
}

export function googleFailure(params) {
  const error = params.get("error");
  const code = params.get("error_code");
  const description = params.get("error_description") || "";
  if (
    error === "invalid_client" ||
    code === "invalid_client" ||
    /\binvalid_client\b/i.test(description)
  )
    return "configuracion";
  if (error === "access_denied" || code === "access_denied") return "cancelado";
  return "error";
}

export function googleReturnUrl(search, hash) {
  const params = new URLSearchParams(search);
  const code = params.get("code");
  if (code && UUID.test(code))
    return "/api/google?" + new URLSearchParams({ code });
  const callbackError = params.has("error")
    ? params
    : new URLSearchParams(hash.slice(1));
  if (callbackError.has("error"))
    return (
      "/api/google?" +
      new URLSearchParams({ reason: googleFailure(callbackError) })
    );
  return null;
}
