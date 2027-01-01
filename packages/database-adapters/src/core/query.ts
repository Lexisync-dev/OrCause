export interface DatabasePlan {
  mode: "read" | "query" | "write";
  text: string;
  values: unknown[];
  limit: number;
}
export function normalizeRows(fields: { name: string }[], rows: unknown[][]) {
  const names = fields.map((f) => f.name);
  if (
    names.length > 64 ||
    new Set(names).size !== names.length ||
    names.some((n) => Object.hasOwn(Object.prototype, n) || n === "prototype")
  )
    throw Error("Invalid result columns.");
  const data = rows.map((row) =>
    Object.fromEntries(names.map((key, i) => [key, row[i]])),
  );
  const json = JSON.stringify(data);
  if (Buffer.byteLength(json) > 60000 || json.includes("\\u0000"))
    throw Error("Invalid database result.");
  return { rowCount: rows.length, rows: JSON.parse(json) };
}
export interface PollSource {
  schema: string;
  table: string;
  key: string;
  event: string;
  start: string;
  timestamp: string;
}
