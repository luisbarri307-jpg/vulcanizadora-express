import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const photoTopic = "workshop-photo-review";

export function sealPhotoJob(id, bytes, token, approvalKey) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    Buffer.from(approvalKey, "hex"),
    nonce,
  );
  cipher.setAAD(Buffer.from(id));
  const sealed = Buffer.concat([
    cipher.update(Buffer.from(token + "\n")),
    cipher.update(bytes),
    cipher.final(),
  ]).toString("base64");
  return {
    id,
    nonce: nonce.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    sealed,
  };
}

export function openPhotoJob(job, approvalKey) {
  const cipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(approvalKey, "hex"),
    Buffer.from(job.nonce, "base64"),
  );
  cipher.setAAD(Buffer.from(job.id));
  cipher.setAuthTag(Buffer.from(job.authTag, "base64"));
  const data = Buffer.concat([
    cipher.update(Buffer.from(job.sealed, "base64")),
    cipher.final(),
  ]);
  const separator = data.indexOf(10);
  return {
    token: data.subarray(0, separator).toString(),
    bytes: data.subarray(separator + 1),
  };
}
