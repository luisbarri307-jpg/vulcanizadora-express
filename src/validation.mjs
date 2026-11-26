const bad = (message) => Object.assign(new Error(message), { status: 400 });
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const SERVICES = ["Diagnóstico", "Mantenimiento", "Revisión general"];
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
    /[<>\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/.test(
      value,
    )
  )
    throw bad("Revisa " + label + ".");
  return value;
}
export function validateAccount(x) {
  const first_name = field(x, "first_name", 50, "tu nombre");
  const last_name = field(x, "last_name", 50, "tus apellidos");
  if (
    first_name.length < 2 ||
    last_name.length < 2 ||
    !/[\p{L}]/u.test(first_name + last_name) ||
    /[\r\n]/.test(first_name + last_name)
  )
    throw bad("Escribe tu nombre y apellidos.");
  const full_name = `${first_name} ${last_name}`;
  const email = field(x, "email", 254, "tu correo").toLowerCase();
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email) || email.includes(".."))
    throw bad("Escribe un correo válido.");
  if (
    typeof x.password !== "string" ||
    x.password.length < 12 ||
    x.password.length > 128 ||
    !x.password.trim()
  )
    throw bad("Usa una contraseña de 12 a 128 caracteres.");
  return { full_name, email, password: x.password };
}
export function validateVehicle(x) {
  const make = field(x, "make", 50, "la marca"),
    model = field(x, "model", 80, "el modelo");
  if (/[\r\n]/.test(make + model))
    throw bad("Marca y modelo deben estar en una sola línea.");
  const raw = field(x, "plate", 20, "la placa").toUpperCase();
  if (!/^[A-Z0-9 -]+$/.test(raw))
    throw bad("La placa solo admite letras, números, espacios y guiones.");
  const plate = raw.replace(/[ -]/g, "");
  if (plate.length < 3 || plate.length > 15)
    throw bad("La placa debe contener entre 3 y 15 letras o números.");
  return { make, model, plate };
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

export function validateLogin(x) {
  const email = field(x, "email", 254, "tu correo").toLowerCase();
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email) || email.includes(".."))
    throw bad("Escribe un correo válido.");
  if (
    typeof x.password !== "string" ||
    !x.password.trim() ||
    x.password.length > 128
  )
    throw bad("Escribe tu contraseña.");
  if (!["cliente", "trabajador", "administrador"].includes(x.role))
    throw bad("Selecciona un perfil válido.");
  return { email, password: x.password, role: x.role };
}
