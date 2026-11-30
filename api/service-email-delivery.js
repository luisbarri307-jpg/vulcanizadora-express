import { QueueClient } from "@vercel/queue";
import { drainServiceEmails } from "../lib/workshop.mjs";
import { UUID } from "../src/validation.mjs";

const queue = new QueueClient({ region: process.env.VERCEL_REGION || "iad1" });
export default queue.handleNodeCallback(
  async ({ requestId }) => {
    if (typeof requestId !== "string" || !UUID.test(requestId)) return;
    const result = await drainServiceEmails(requestId);
    if (result?.retry || result?.more) {
      throw Error("Quedan avisos de servicio por procesar.");
    }
  },
  { retry: () => ({ afterSeconds: 125 }) },
);
