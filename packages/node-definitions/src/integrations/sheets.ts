import { defineCredential, defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { valueMode } from "../core/node-property";
import { invalid, isExpression, validCredentialId } from "../core/validation";

const writes = { key: "operation", values: ["append", "update"] };
export const sheetsNode = defineNode({
  type: "googleSheets",
  name: "Google Sheets",
  version: 1,
  ports: ["out"],
  http: "authenticated",
  credentials: [
    defineCredential({
      type: "google.sheets",
      version: 1,
      name: "Google Sheets",
      kind: "googleOAuth",
      oauthAction: "googleSheets",
    }),
  ],
  properties: [
    {
      key: "credentialId",
      type: "string",
      label: "Google Sheets account",
      default: "",
      required: true,
    },
    {
      key: "operation",
      type: "select",
      label: "Operation",
      options: {
        read: "Read range",
        append: "Append rows",
        update: "Update range",
      },
      default: "read",
    },
    {
      key: "spreadsheetId",
      type: "string",
      label: "Spreadsheet ID",
      help: "Copy the ID between /d/ and /edit in the spreadsheet URL.",
      default: "",
      required: true,
    },
    {
      key: "sheet",
      type: "string",
      label: "Sheet name",
      default: "Sheet1",
      required: true,
    },
    {
      key: "range",
      type: "string",
      label: "Range (A1 notation)",
      default: "A1:D100",
      required: true,
      help: "Use a bounded range. Append finds the table in this range. Update writes from the first cell.",
    },
    {
      ...valueMode,
      type: "select",
      key: "valueMode",
      default: "fixed",
      when: writes,
    },
    {
      key: "value",
      type: "string",
      label: "Rows",
      default: "",
      multiline: true,
      expressionMode: "valueMode",
      when: writes,
      help: 'Use a JSON array of rows, for example [["Order 42", 15, true]].',
    },
  ],
});

function column(letters: string) {
  return [...letters.toUpperCase()].reduce(
    (n, c) => n * 26 + c.charCodeAt(0) - 64,
    0,
  );
}

export function sheetsRange(
  spreadsheetId: unknown,
  sheet: unknown,
  range: unknown,
) {
  if (
    typeof spreadsheetId !== "string" ||
    !/^[a-zA-Z0-9_-]{10,128}$/.test(spreadsheetId)
  )
    invalid("Enter a spreadsheet ID, without the URL.");
  if (
    typeof sheet !== "string" ||
    !sheet.trim() ||
    sheet.length > 100 ||
    /[\p{Cc}\p{Cs}\\/:?*[\]]/u.test(sheet)
  )
    invalid("Enter a valid sheet name.");
  const match =
    typeof range === "string" &&
    /^([a-z]{1,3})([1-9]\d{0,6})(?::([a-z]{1,3})([1-9]\d{0,6}))?$/i.exec(range);
  if (!match) invalid("Use a cell or bounded range such as A1:D100.");
  const [, left, top, right = left, bottom = top] = match;
  const width = column(right) - column(left) + 1,
    height = Number(bottom) - Number(top) + 1;
  if (
    column(right) > 18278 ||
    width < 1 ||
    height < 1 ||
    width > 100 ||
    height > 1000 ||
    width * height > 5000
  )
    invalid("Use up to 100 columns, 1,000 rows and 5,000 cells.");
  return { width, height, a1: `'${sheet.replaceAll("'", "''")}'!${range}` };
}
export function sheetRows(
  value: unknown,
  limits: { width: number; height: number },
  read = false,
): (string | number | boolean)[][] {
  if (
    !Array.isArray(value) ||
    (!read && !value.length) ||
    value.length > limits.height ||
    value.some(
      (row) =>
        !Array.isArray(row) ||
        (!read && !row.length) ||
        row.length > limits.width ||
        row.some(
          (cell) =>
            typeof cell !== "string" &&
            typeof cell !== "boolean" &&
            !Number.isFinite(cell),
        ),
    )
  )
    invalid(
      "Use rows of text, numbers or booleans that fit the selected range.",
    );
  if (new TextEncoder().encode(JSON.stringify(value)).length > 60000)
    invalid("Reduce the selected data to 60 KB or less.");
  return value;
}
export function parseRows(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    invalid("Enter a JSON array of rows.");
  }
}
export const sheetsDefinition = integrationDefinition(sheetsNode, {
  category: "integrations",
  color: "#16a34a",
  hint: "Read values, append rows or update cells. Writes store literal values and do not evaluate formulas.",
  validate(config) {
    if (!validCredentialId(config.credentialId))
      invalid("Choose a Google Sheets account.");
    const limits = sheetsRange(
      config.spreadsheetId,
      config.sheet,
      config.range,
    );
    if (config.operation !== "read" && !isExpression(config))
      sheetRows(parseRows(config.value), limits);
  },
});
