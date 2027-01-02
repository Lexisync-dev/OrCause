function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes));
}
export const maxFileBytes = 24 * 1024;
function metadata(name: unknown, mime: unknown) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 128 ||
    /[/\\\p{Cc}\p{Cf}]/u.test(name) ||
    /^\.{1,2}$/.test(name) ||
    typeof mime !== "string" ||
    !/^[-\w.+]{1,40}\/[-\w.+]{1,80}$/.test(mime)
  )
    throw Error("Invalid file metadata.");
  return { name, mime };
}
export function file(name: string, mime: string, bytes: Uint8Array) {
  if (!(bytes instanceof Uint8Array) || bytes.length > maxFileBytes)
    throw Error("File exceeds 24 KiB.");
  return { ...metadata(name, mime), size: bytes.length, base64: encode(bytes) };
}
export function decodeFile(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Expected a file.");
  const { name, mime, size, base64 } = input as Record<string, unknown>;
  if (typeof base64 !== "string" || base64.length > (maxFileBytes * 4) / 3)
    throw Error("Invalid file encoding.");
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  if (bytes.length !== size || encode(bytes) !== base64)
    throw Error("Invalid file encoding.");
  return { ...metadata(name, mime), bytes };
}
export async function readFileResponse(
  response: Response,
  name: string,
  secret: string,
) {
  if (!response.body) throw Error("Missing file stream.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    if (
      !response.ok ||
      Number(response.headers.get("content-length")) > maxFileBytes
    )
      throw Error("File unavailable or too large.");
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxFileBytes) throw Error("File exceeds 24 KiB.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (
    !secret ||
    new TextDecoder().decode(bytes).includes(secret) ||
    encode(bytes).includes(secret)
  )
    throw Error("Unsafe file response.");
  return file(
    name,
    response.headers.get("content-type")?.split(";")[0].trim() ||
      "application/octet-stream",
    bytes,
  );
}
