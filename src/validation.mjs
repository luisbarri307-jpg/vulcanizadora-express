import { repairZones } from "./vehicle-catalog.mjs";
const bad = (message) => Object.assign(new Error(message), { status: 400 });
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const ROLES = ["cliente", "trabajador", "administrador"];
export const SERVICES = ["Diagnóstico", "Mantenimiento", "Revisión general"];
const personName = /^\p{L}[\p{L}\p{M}]*(?:[ .’'-]+[\p{L}\p{M}]+)*\.?$/u;
const vehicleText = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .&+()/'’_-]*$/u;
export const invalidText =
  /[<>\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/u;
function field(x, name, max, label = name) {
  if (!x || typeof x !== "object" || Array.isArray(x))
    throw bad("Formulario no válido.");
  const v = x[name];
  if (typeof v !== "string") throw bad("Revisa " + label + ".");
  const value = v
    .normalize("NFC")
    .trim()
    .replace(/[ \t]+/g, " ");
  if (
    !value ||
    value.length > max ||
    invalidText.test(v.replace(/\r\n/g, "\n"))
  )
    throw bad("Revisa " + label + ".");
  return value;
}
export function registrationInput(x) {
  const first_name = field(x, "first_name", 50, "tu nombre");
  const last_name = field(x, "last_name", 50, "tus apellidos");
  if (
    first_name.length < 2 ||
    last_name.length < 2 ||
    !personName.test(first_name) ||
    !personName.test(last_name)
  )
    throw bad("Escribe tu nombre y apellidos.");
  const email = validateEmail(x);
  if (
    typeof x.password !== "string" ||
    x.password.length < 12 ||
    x.password.length > 128 ||
    !x.password.trim() ||
    /[\u0000-\u001f\u007f]/u.test(x.password)
  )
    throw bad("Usa una contraseña de 12 a 128 caracteres.");
  return { first_name, last_name, email, password: x.password };
}
export function validateAccount(x) {
  const { first_name, last_name, email, password } = registrationInput(x);
  return { full_name: `${first_name} ${last_name}`, email, password };
}
function vehicleName(x) {
  const make = field(x, "make", 50, "la marca"),
    model = field(x, "model", 80, "el modelo");
  if (
    !vehicleText.test(make) ||
    !vehicleText.test(model) ||
    !/\p{L}/u.test(make)
  )
    throw bad("Escribe una marca y un modelo válidos en una sola línea.");
  return { make, model };
}
export function validateVehicle(x) {
  const name = vehicleName(x);
  return { ...name, plate: validatePlate(x.plate) };
}
export const PLATE_HINT = "Usa de 3 a 15 caracteres con letras y números. Ejemplo: ABC-123.";
export const normalizePlate = (value) => value.replace(/[ -]/g, "").toUpperCase();

export function validatePlate(value) {
  if (typeof value !== "string" || value.length > 20 || !/^[A-Za-z0-9 -]+$/.test(value))
    throw bad("Escribe una placa válida. " + PLATE_HINT);
  const raw = value.trim();
  if (!/^[A-Za-z0-9]+(?:[ -][A-Za-z0-9]+)*$/.test(raw))
    throw bad("Separa los grupos de la placa con un espacio o un guion.");
  const plate = normalizePlate(raw);
  if (plate.length < 3 || plate.length > 15 || !/[A-Z]/.test(plate) || !/[0-9]/.test(plate))
    throw bad(PLATE_HINT);
  return plate;
}
export function validateRequest(x) {
  const vehicle_id = field(x, "vehicle_id", 36, "el vehículo");
  if (!UUID.test(vehicle_id)) throw bad("Selecciona un vehículo válido.");
  const service = field(x, "service", 100, "el servicio");
  if (!SERVICES.includes(service))
    throw bad("Selecciona un servicio de la lista.");
  const description = field(x, "description", 2000, "la descripción");
  if (description.length < 5)
    throw bad("Describe el problema con al menos 5 caracteres.");
  return { vehicle_id, service, description };
}

export function validateEmail(x) {
  const email = field(x, "email", 254, "tu correo").toLowerCase();
  if (
    !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(
      email,
    ) ||
    email.indexOf("@") > 64
  )
    throw bad("Escribe un correo válido.");
  return email;
}
export function validateLogin(x) {
  const email = validateEmail(x);
  if (
    typeof x.password !== "string" ||
    !x.password.trim() ||
    x.password.length > 128 ||
    /[\u0000-\u001f\u007f]/u.test(x.password)
  )
    throw bad("Escribe tu contraseña.");
  if (!ROLES.includes(x.role)) throw bad("Selecciona un perfil válido.");
  return { email, password: x.password, role: x.role };
}

export function validateDirectory(x) {
  const name = vehicleName(x);
  return {
    ...name,
    notes:
      typeof x.notes === "string" && !x.notes.trim()
        ? ""
        : field(x, "notes", 300, "las notas"),
  };
}

export function validateThread(x) {
  const request_id = field(x, "request_id", 36, "el servicio");
  if (
    !UUID.test(request_id) ||
    !["trabajador", "administrador"].includes(x.channel)
  )
    throw bad("Elige una conversación válida.");
  return { request_id, channel: x.channel };
}

export const VEHICLE_PHOTO_NOTICE =
  "Solo se permiten imágenes donde se vea claramente un auto.";

export function validateMessage(x, hasPhoto = false) {
  const thread = validateThread(x);
  if (typeof x.content === "string" && !x.content.trim()) {
    if (!hasPhoto)
      throw bad("Escribe un mensaje o adjunta una foto de un auto.");
    return { ...thread, content: "" };
  }
  return {
    ...thread,
    content: field(x, "content", 2000, "el mensaje"),
  };
}

export function validateServiceProgress(x) {
  const phase = field(x, "phase", 20, "la etapa");
  const zone = field(x, "zone", 24, "la zona del vehículo");
  if (!["recibida", "diagnostico", "reparacion", "listo"].includes(phase))
    throw bad("Selecciona una etapa válida.");
  if (!Object.hasOwn(repairZones, zone))
    throw bad("Selecciona una zona válida.");
  return {
    phase,
    zone,
    title: field(x, "title", 100, "el título"),
    note: field(x, "note", 2000, "los detalles del avance"),
  };
}
