import { sheetRows, sheetsRange } from "@workflow/node-definitions";
import { record } from "../core/json";
import type { GoogleRequest } from "./delivery";
export const sheetsRequest: GoogleRequest = ({
  operation,
  spreadsheetId,
  sheet,
  range,
  rows,
}) => {
  const limits = sheetsRange(spreadsheetId, sheet, range);
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(limits.a1).replaceAll("'", "%27")}`;
  if (operation === "read")
    return {
      method: "GET",
      url: `${base}?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE`,
      receipt(result) {
        if (typeof result.range !== "string") throw Error("Invalid range.");
        const values = sheetRows(
          result.values === undefined ? [] : result.values,
          limits,
          true,
        );
        return { range: result.range, rows: values, rowCount: values.length };
      },
    };
  if (operation !== "append" && operation !== "update")
    throw Error("Invalid Sheets operation.");
  const append = operation === "append";
  return {
    method: append ? "POST" : "PUT",
    url: append
      ? `${base}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`
      : `${base}?valueInputOption=RAW`,
    body: { majorDimension: "ROWS", values: sheetRows(rows, limits) },
    receipt(result) {
      const { updatedRange, updatedRows, updatedCells } = record(
        append ? result.updates : result,
      );
      if (
        typeof updatedRange !== "string" ||
        !Number.isSafeInteger(updatedRows) ||
        !Number.isSafeInteger(updatedCells)
      )
        throw Error("Invalid Sheets receipt.");
      return {
        updatedRange,
        updatedRows: Number(updatedRows),
        updatedCells: Number(updatedCells),
      };
    },
  };
};
