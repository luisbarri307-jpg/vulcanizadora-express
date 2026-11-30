import cocoSsd from "@tensorflow-models/coco-ssd";
import tf from "@tensorflow/tfjs-core";
import "@tensorflow/tfjs-backend-cpu";
import "@tensorflow/tfjs-backend-wasm";
import jpeg from "jpeg-js";

import { PHOTO_MAX_BYTES } from "./photo-input.mjs";
import { VEHICLE_PHOTO_NOTICE } from "../src/validation.mjs";

const vehicleClasses = new Set(["car", "truck"]);
let detectorPromise;

function detector() {
  detectorPromise ??= tf
    .setBackend("wasm")
    .catch(() => false)
    .then((ready) => ready || tf.setBackend("cpu"))
    .then(() => cocoSsd.load({ base: "lite_mobilenet_v2" }))
    .catch((error) => {
      detectorPromise = undefined;
      throw error;
    });
  return detectorPromise;
}

export function isVehicleSubject(detections, width, height, closeup = false) {
  const coveredArea = ({ bbox: [x, y, w, h] }) =>
    (Math.max(0, Math.min(width, x + w) - Math.max(0, x)) *
      Math.max(0, Math.min(height, y + h) - Math.max(0, y))) /
    (width * height);
  if (
    detections.some(
      (item) =>
        item.class === "person" &&
        item.score >= 0.6 &&
        coveredArea(item) >= 0.15,
    )
  )
    return false;
  return detections.some((item) => {
    if (!vehicleClasses.has(item.class)) return false;
    const area = coveredArea(item);
    if (
      !(item.score >= 0.52 && area >= 0.12) &&
      !(item.score >= 0.4 && area >= 0.26) &&
      !(closeup && item.score >= 0.32 && area >= 0.65)
    )
      return false;
    return !detections.some(
      (other) =>
        !vehicleClasses.has(other.class) &&
        other.score >= 0.6 &&
        other.score > item.score &&
        coveredArea(other) >= Math.max(0.2, area * 1.15),
    );
  });
}

async function inspectPhoto(model, photo, offset, fraction, minScore) {
  const scale = Math.min(1, 384 / Math.max(photo.width, photo.height));
  const width = Math.max(1, Math.round(photo.width * scale));
  const height = Math.max(1, Math.round(photo.height * scale));
  const rgb = new Int32Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const row =
      Math.floor((offset + (y / height) * fraction) * photo.height) *
      photo.width;
    for (let x = 0; x < width; x++) {
      const source =
        (row + Math.floor((offset + (x / width) * fraction) * photo.width)) * 4;
      const target = (y * width + x) * 3;
      rgb[target] = photo.data[source];
      rgb[target + 1] = photo.data[source + 1];
      rgb[target + 2] = photo.data[source + 2];
    }
  }
  const input = tf.tensor3d(rgb, [height, width, 3], "int32");
  try {
    const objects = await model.detect(input, 20, minScore);
    return { objects, width, height };
  } finally {
    input.dispose();
  }
}

export async function approveVehiclePhoto(bytes) {
  let photo;
  try {
    photo = jpeg.decode(bytes, {
      useTArray: true,
      maxResolutionInMP: 3,
      maxMemoryUsageInMB: 48,
      tolerantDecoding: false,
    });
  } catch {
    throw Object.assign(new Error("No se pudo abrir la foto como JPEG."), {
      status: 400,
    });
  }

  let approved;
  try {
    const model = await detector();
    const full = await inspectPhoto(model, photo, 0, 1, 0.4);
    approved = isVehicleSubject(full.objects, full.width, full.height);
    const ambiguousVehicle = full.objects.some(
      (item) =>
        (vehicleClasses.has(item.class) || item.class === "motorcycle") &&
        item.score >= 0.48,
    );
    const otherSubject = full.objects.some(
      (item) =>
        !vehicleClasses.has(item.class) &&
        item.class !== "motorcycle" &&
        item.score >= 0.6,
    );
    if (!approved && ambiguousVehicle && !otherSubject) {
      for (const offset of [0.1, 0, 0.2]) {
        const crop = await inspectPhoto(model, photo, offset, 0.8, 0.3);
        if (isVehicleSubject(crop.objects, crop.width, crop.height, true)) {
          approved = true;
          break;
        }
      }
    }
  } catch {
    throw Object.assign(
      new Error("No se pudo revisar la foto. Intenta más tarde."),
      { status: 503 },
    );
  }
  if (!approved)
    throw Object.assign(new Error(VEHICLE_PHOTO_NOTICE), { status: 422 });

  const clean = jpeg.encode(photo, 80).data;
  if (clean.length > PHOTO_MAX_BYTES)
    throw Object.assign(
      new Error("La foto es demasiado grande. Elige una imagen más pequeña."),
      { status: 400 },
    );
  return clean.toString("base64");
}
