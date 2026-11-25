const bad = (message) => Object.assign(new Error(message), { status: 400 });
function field(x, name, max) {
  const v = x[name];
  if (typeof v !== "string" || !v.trim() || v.trim().length > max)
    throw bad("Revisa el campo " + name + ".");
  return v.trim();
}
export function validateVehicle(x) {
  return {
    make: field(x, "make", 50),
    model: field(x, "model", 80),
    plate: field(x, "plate", 20).toUpperCase(),
  };
}
export function validateRequest(x) {
  const vehicle_id = field(x, "vehicle_id", 36);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(vehicle_id))
    throw bad("Selecciona un vehículo.");
  return {
    vehicle_id,
    service: field(x, "service", 100),
    description: field(x, "description", 2000),
  };
}
