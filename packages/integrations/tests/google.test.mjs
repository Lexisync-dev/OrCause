import { expect, test } from "bun:test";
import { gmailRequest, googleDelivery, sheetsRequest } from "../src";

const input = {
  to: "ops@example.org",
  subject: "Révision 🚀 ".repeat(12),
  text: "Hello\n東京",
};
const authorize = (send) => send("synthetic-token", "demo@example.org");
test("Gmail sends one safe UTF-8 message, folds headers and reduces the receipt", async () => {
  let mime;
  const client = googleDelivery(
    gmailRequest,
    authorize,
    undefined,
    async (url, init) => {
      expect(url).toBe(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      );
      expect(init.redirect).toBe("error");
      mime = Buffer.from(JSON.parse(init.body).raw, "base64url").toString();
      return Response.json({
        id: "message",
        threadId: "thread",
        snippet: "private",
      });
    },
  );
  expect((await client.request(input)).body).toEqual({
    id: "message",
    threadId: "thread",
  });
  expect(mime).toStartWith(
    "From: demo@example.org\r\nTo: ops@example.org\r\nSubject: ",
  );
  const [headers, body] = mime.split("\r\n\r\n");
  expect(Buffer.from(body, "base64").toString()).toBe("Hello\r\n東京");
  expect(
    [...headers.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)]
      .map((m) => Buffer.from(m[1], "base64").toString())
      .join(""),
  ).toBe(input.subject);
  await expect(client.request(input)).rejects.toThrow();
});
test("Gmail rejects injected headers and hides remote errors", async () => {
  for (const patch of [
    { to: "a@example.org\r\nCc: x@example.org" },
    { subject: "one\nBcc: injected" },
    { text: "" },
  ])
    expect(() =>
      gmailRequest({ ...input, ...patch }, "me@example.org"),
    ).toThrow();
  const client = googleDelivery(
    gmailRequest,
    authorize,
    undefined,
    async () => new Response("private", { status: 429 }),
  );
  await expect(client.request(input)).rejects.toMatchObject({
    code: "GOOGLE_LIMIT",
  });
});

const range = {
  spreadsheetId: "example-id123",
  sheet: "O'Brien & Co",
  range: "A1:B2",
};
test("Sheets reads bounded ranges including missing values without a GET body", async () => {
  for (const rows of [
    undefined,
    [
      ["Day", false],
      [23, 42],
    ],
  ]) {
    const client = googleDelivery(
      sheetsRequest,
      authorize,
      undefined,
      async (url, init) => {
        expect(url).toBe(
          "https://sheets.googleapis.com/v4/spreadsheets/example-id123/values/%27O%27%27Brien%20%26%20Co%27!A1%3AB2?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE",
        );
        expect(init.method).toBe("GET");
        expect(init.body).toBeUndefined();
        return Response.json({ range: range.range, values: rows });
      },
    );
    expect(
      (await client.request({ ...range, operation: "read" })).body,
    ).toEqual({
      range: "A1:B2",
      rows: rows ?? [],
      rowCount: rows?.length ?? 0,
    });
  }
});
test("Sheets append and update use literal values and return only counters and location", async () => {
  for (const operation of ["append", "update"]) {
    const rows = [["=1+2", true]];
    const receipt = {
      updatedRows: 1,
      updatedCells: 2,
      updatedRange: "Sheet1!A1:B1",
    };
    const client = googleDelivery(
      sheetsRequest,
      authorize,
      undefined,
      async (url, init) => {
        expect(new URL(url).searchParams.get("valueInputOption")).toBe("RAW");
        expect(init.method).toBe(operation === "append" ? "POST" : "PUT");
        expect(JSON.parse(init.body)).toEqual({
          majorDimension: "ROWS",
          values: rows,
        });
        return Response.json({
          ...(operation === "append" ? { updates: receipt } : receipt),
          other: "private",
        });
      },
    );
    expect((await client.request({ ...range, operation, rows })).body).toEqual(
      receipt,
    );
  }
});
test("Sheets rejects arbitrary paths, invalid cells and data outside the selected range", () => {
  for (const patch of [
    { range: "B3:A1" },
    { range: "A1:ZZ999" },
    { range: "A:A" },
    { sheet: "../escape" },
    { spreadsheetId: "../test" },
    { operation: "delete" },
    { rows: [[1, 2, 3]] },
    { rows: [[{}]] },
    { rows: [["a".repeat(60001)]] },
  ])
    expect(() =>
      sheetsRequest({ ...range, operation: "update", rows: [[1]], ...patch }),
    ).toThrow();
});
