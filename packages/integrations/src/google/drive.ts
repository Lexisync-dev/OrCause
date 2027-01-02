import { decodeFile, file } from "@workflow/binary";
import { record } from "../core/json";
import type { GoogleRequest } from "./delivery";

const base = "https://www.googleapis.com/drive/v3/files";
const fields = "id,name,mimeType,modifiedTime";
function metadata(input: unknown) {
  const { id, name, mimeType, modifiedTime } = record(input);
  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    name.length > 256 ||
    typeof mimeType !== "string" ||
    typeof modifiedTime !== "string" ||
    !/^[-\w]{1,160}$/.test(id) ||
    mimeType.length > 128 ||
    modifiedTime.length > 64
  )
    throw Error("Invalid Drive metadata.");
  return { id, name, mimeType, modifiedTime };
}
export const driveRequest: GoogleRequest = ({
  operation,
  fileId,
  name,
  value,
}) => {
  if (
    typeof name !== "string" ||
    name.length > 128 ||
    /[\p{Cc}\p{Cf}]/u.test(name)
  )
    throw Error("Invalid file name.");
  if (operation === "search") {
    const q =
      "trashed = false" +
      (name
        ? ` and name contains '${name.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`
        : "");
    const params = new URLSearchParams({
      q,
      pageSize: "50",
      fields: `nextPageToken,files(${fields})`,
      orderBy: "modifiedTime desc",
    });
    return {
      method: "GET",
      url: `${base}?${params}`,
      receipt(result) {
        if (!Array.isArray(result.files) || result.files.length > 50)
          throw Error("Invalid Drive list.");
        return {
          files: result.files.map(metadata),
          hasMore: !!result.nextPageToken,
        };
      },
    };
  }
  if (operation === "upload") {
    const data =
      typeof value === "string"
        ? file(
            name || "upload.txt",
            "text/plain",
            new TextEncoder().encode(value),
          )
        : value;
    const decoded = decodeFile(data);
    const filename = name || decoded.name;
    const boundary = `orcause_${crypto.randomUUID()}`;
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: filename })}\r\n--${boundary}\r\nContent-Type: ${decoded.mime}\r\n\r\n`,
      decoded.bytes.slice(),
      `\r\n--${boundary}--\r\n`,
    ]);
    return {
      method: "POST",
      url: `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${fields}`,
      multipart: { type: `multipart/related; boundary=${boundary}`, body },
      receipt: metadata,
    };
  }
  if (typeof fileId !== "string" || !/^[-\w]{1,160}$/.test(fileId))
    throw Error("Expected a Drive file ID.");
  if (operation === "download")
    return {
      method: "GET",
      url: `${base}/${fileId}?alt=media`,
      download: `${fileId}.bin`,
      receipt: metadata,
    };
  if (operation === "rename" && name.trim())
    return {
      method: "PATCH",
      url: `${base}/${fileId}?fields=${fields}`,
      body: { name },
      receipt: metadata,
    };
  throw Error("Invalid Drive operation.");
};
