import { hasSpecificModel, vehicleCatalog } from "./vehicle-catalog.mjs";

// Length, width, height and body proportions, in catalog order.
/** @type {[number, number, number, string][]} */
const dimensions = [
  [4.5, 1.82, 1.42, "sedan"],
  [4.76, 1.85, 1.43, "sedan"],
  [4.48, 1.85, 1.59, "suv"],
  [4.71, 1.83, 1.44, "sedan"],
  [4.5, 1.84, 1.64, "suv"],
  [4.76, 1.92, 1.66, "suv"],
  [4.49, 1.7, 1.49, "sedan"],
  [4.47, 1.73, 1.47, "sedan"],
  [5.37, 1.9, 1.81, "pickup"],
  [3.64, 1.6, 1.48, "hatch"],
  [4.27, 1.79, 1.63, "suv"],
  [4.54, 1.83, 1.56, "suv"],
  [4.31, 1.67, 1.51, "sedan"],
  [5.03, 1.92, 1.46, "coupe"],
  [4.89, 1.84, 1.69, "suv"],
  [4.59, 1.88, 1.68, "suv"],
  [5.89, 2.03, 1.95, "pickup"],
  [4.04, 1.73, 1.48, "hatch"],
  [4.38, 1.83, 1.45, "hatch"],
  [4.81, 1.92, 1.4, "coupe"],
  [5.37, 1.92, 1.88, "pickup"],
  [4.55, 1.75, 1.47, "sedan"],
  [4.67, 1.8, 1.41, "sedan"],
  [4.69, 1.87, 1.68, "suv"],
  [4.57, 1.84, 1.61, "suv"],
  [4.33, 1.79, 1.63, "suv"],
  [3.81, 1.68, 1.52, "hatch"],
  [4.64, 1.86, 1.66, "suv"],
  [4.64, 1.8, 1.44, "sedan"],
  [4.55, 1.77, 1.47, "sedan"],
  [4.07, 1.73, 1.45, "hatch"],
  [4.39, 1.8, 1.63, "suv"],
  [4.66, 1.86, 1.67, "suv"],
  [4.06, 1.7, 1.5, "hatch"],
  [4.66, 1.8, 1.44, "sedan"],
  [4.4, 1.8, 1.54, "suv"],
  [4.58, 1.85, 1.68, "suv"],
  [3.83, 1.67, 1.52, "hatch"],
  [5.26, 1.85, 1.83, "pickup"],
  [4.64, 1.82, 1.45, "sedan"],
  [4.33, 1.66, 1.39, "sedan"],
  [4.5, 1.74, 1.46, "sedan"],
  [4.66, 1.84, 1.72, "suv"],
  [4.34, 1.8, 1.68, "suv"],
  [3.73, 1.58, 1.49, "hatch"],
  [4.15, 1.78, 1.54, "suv"],
  [4.06, 1.78, 1.44, "hatch"],
  [4.37, 1.8, 1.46, "hatch"],
  [3.65, 1.65, 1.73, "utility"],
  [3.86, 1.74, 1.49, "hatch"],
  [4.18, 1.78, 1.61, "suv"],
  [4.4, 1.73, 1.69, "utility"],
  [4.63, 1.78, 1.44, "sedan"],
  [5.33, 1.86, 1.82, "pickup"],
  [4.6, 1.86, 1.69, "suv"],
  [4.43, 1.74, 1.48, "sedan"],
  [4.28, 1.79, 1.46, "hatch"],
  [4.74, 1.8, 1.46, "sedan"],
  [4.08, 1.75, 1.45, "hatch"],
  [4.49, 1.71, 1.57, "pickup"],
  [4.47, 1.84, 1.62, "suv"],
  [4.39, 1.7, 1.47, "sedan"],
];
const key = (text) =>
  text
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const previews = new Map(
  vehicleCatalog.map((car, index) => [
    key(car.make + car.model),
    { car, specs: dimensions[index], version: index },
  ]),
);

export function vehiclePreview(vehicle) {
  if (!vehicle) return null;
  const id = key(vehicle.make + vehicle.model);
  if (hasSpecificModel(vehicle)) return { id, kind: "exact" };
  const matched =
    previews.get(id) ??
    [...previews.values()].find(
      ({ car }) =>
        key(car.make) === key(vehicle.make) &&
        key(vehicle.model).startsWith(key(car.model)),
    );
  if (matched)
    return {
      id,
      kind: "reference",
      specs: matched.specs,
      version: matched.version,
    };
  const version = [...id].reduce(
    (sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0,
    0,
  );
  const body = /escalade|suburban|tahoe|suv|cherokee/.test(id)
    ? "suv"
    : /supra|mustang|camaro|coupe/.test(id)
      ? "coupe"
      : /pickup|ram|silverado/.test(id)
        ? "pickup"
        : "sedan";
  /** @type {Record<string, [number, number, number, string]>} */
  const fallback = {
    suv: [4.94, 1.96, 1.79, body],
    coupe: [4.45, 1.85, 1.32, body],
    pickup: [5.3, 1.91, 1.81, body],
    sedan: [4.52, 1.78, 1.46, body],
  };
  return { id, kind: "generic", specs: fallback[body], version };
}
