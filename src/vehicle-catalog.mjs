export const vehicleCatalog = [
  ["Audi", ["A3", "A4", "Q3"]],
  ["BMW", ["Serie 3", "X1", "X3"]],
  ["Chevrolet", ["Aveo", "Onix", "S10 Max", "Spark", "Tracker", "Trax"]],
  ["Dodge", ["Attitude", "Challenger R/T", "Journey"]],
  ["Ford", ["Escape", "F-150", "Fiesta", "Focus", "Mustang", "Ranger"]],
  ["Honda", ["City", "Civic", "CR-V", "HR-V"]],
  ["Hyundai", ["Creta", "Grand i10", "Tucson"]],
  ["Kia", ["Forte", "K3", "Rio", "Seltos", "Sportage"]],
  ["Mazda", ["Mazda2", "Mazda3", "CX-30", "CX-5"]],
  ["Nissan", ["March", "NP300", "Sentra", "Tsuru", "Versa", "X-Trail"]],
  ["Renault", ["Duster", "Kwid"]],
  ["SEAT", ["Arona", "Ibiza", "León"]],
  ["Suzuki", ["Jimny", "Swift", "Vitara"]],
  ["Toyota", ["Avanza", "Corolla", "Hilux", "RAV4", "Yaris"]],
  ["Volkswagen", ["Golf", "Jetta", "Polo", "Saveiro", "Taos", "Vento"]],
].flatMap(([make, models]) => models.map((model) => ({ make, model })));

const normalize = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

export function searchVehicles(query) {
  const words = normalize(query).split(/\s+/);
  return vehicleCatalog.filter(({ make, model }) =>
    words.every((word) => normalize(make + " " + model).includes(word)),
  );
}

export function hasSpecificModel(vehicle) {
  return (
    !!vehicle &&
    normalize(vehicle.make) === "dodge" &&
    normalize(vehicle.model).replace(/[\s/.-]/g, "") === "challengerrt"
  );
}

export const repairZones = {
  general: "Revisión general",
  motor: "Zona del motor",
  frente: "Parte delantera",
  trasera: "Parte trasera",
  ruedas_delanteras: "Ruedas delanteras",
  ruedas_traseras: "Ruedas traseras",
  interior: "Habitáculo",
  inferior: "Parte inferior",
};
