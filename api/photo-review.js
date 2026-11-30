import { QueueClient } from "@vercel/queue";
import { openPhotoJob } from "../lib/photo-jobs.mjs";
import { finishPhotoJob } from "../lib/workshop.mjs";
import { approveVehiclePhoto } from "../lib/vehicle-photo.mjs";

const queue = new QueueClient({ region: process.env.VERCEL_REGION || "iad1" });
export default queue.handleNodeCallback(
  async (job, { deliveryCount }) => {
    const { bytes, token } = openPhotoJob(job, process.env.PHOTO_APPROVAL_KEY);
    let approved;
    try {
      approved = await approveVehiclePhoto(bytes);
    } catch (error) {
      if (error.status === 400 || error.status === 422) {
        await finishPhotoJob(job.id, token, "rechazada");
        return;
      }
      if (deliveryCount < 5) throw error;
      await finishPhotoJob(job.id, token, "fallida");
      return;
    }
    await finishPhotoJob(job.id, token, "aprobada", approved, job.requestId);
  },
  { retry: () => ({ afterSeconds: 15 }) },
);
