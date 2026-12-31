import { expect, test } from "bun:test";
import { gmailRequest, googleDelivery } from "../src";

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
