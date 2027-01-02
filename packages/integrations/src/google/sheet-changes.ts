import { sheetRows, watchRange } from "@workflow/node-definitions";
import { record } from "../core/json";
import type { Page, Read } from "./poll";

async function fingerprint(row: unknown[]) {
  if (!row.some((cell) => cell !== "")) return "";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(row)),
  );
  return Array.from(new Uint8Array(digest, 0, 16), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function sheetChanges(
  config: Readonly<Record<string, string>>,
  cursor: string | null,
  read: Read,
): Promise<Page> {
  const { spreadsheetId, sheet, range, event } = config;
  const limits = watchRange(config);
  const path = encodeURIComponent(limits.a1).replaceAll("'", "%27");
  const result = await read(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${path}?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE`,
  );
  if (typeof result.range !== "string")
    throw Error("Missing spreadsheet range.");
  const rows = sheetRows(
    result.values === undefined ? [] : result.values,
    limits,
    true,
  );
  const hashes = await Promise.all(rows.map(fingerprint));
  // A new activation starts its own sequence. Store only hashes, never raw cell data.
  if (cursor === null)
    return {
      events: [],
      cursor: JSON.stringify({
        session: crypto.randomUUID(),
        generation: 0,
        hashes,
      }),
    };
  const { session, generation, hashes: old } = record(JSON.parse(cursor));
  if (
    typeof session !== "string" ||
    typeof generation !== "number" ||
    !Number.isSafeInteger(generation) ||
    !Array.isArray(old) ||
    old.length > 50 ||
    old.some((v) => typeof v !== "string" || !/^([0-9a-f]{32})?$/.test(v))
  )
    throw Error("Invalid Sheets checkpoint.");
  if (JSON.stringify(old) === JSON.stringify(hashes))
    return { events: [], cursor };
  const events: Page["events"] = [];
  const start = Number(range.match(/\d+/)?.[0]);
  for (const [index, hash] of hashes.entries()) {
    if (!hash || hash === old[index]) continue;
    const type = old[index] ? "row.updated" : "row.created";
    const rowNumber = start + index;
    if (type === event)
      events.push({
        id: `${session}:${generation + 1}:${rowNumber}`,
        type,
        body: { spreadsheetId, sheet, rowNumber, values: rows[index] },
      });
  }
  return {
    events,
    cursor: JSON.stringify({ session, generation: generation + 1, hashes }),
  };
}
