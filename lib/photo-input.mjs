export const PHOTO_MAX_BYTES = 1_500_000;

export function validatePhoto(base64) {
  const invalid = () =>
    Object.assign(new Error("Usa una foto JPEG válida de hasta 1.5 MB."), {
      status: 400,
    });
  if (
    typeof base64 !== "string" ||
    base64.length > 2_000_000 ||
    base64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)
  )
    throw invalid();
  const bytes = Buffer.from(base64, "base64");
  if (
    bytes.length < 5 ||
    bytes.length > PHOTO_MAX_BYTES ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[2] !== 0xff ||
    bytes.at(-2) !== 0xff ||
    bytes.at(-1) !== 0xd9 ||
    bytes.toString("base64") !== base64
  )
    throw invalid();
  return bytes;
}
