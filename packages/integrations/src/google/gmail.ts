import { gmailHeaders, gmailText, mailbox } from "@workflow/node-definitions";
import type { GoogleRequest } from "./delivery";

function base64(text: string) {
  return btoa(
    Array.from(new TextEncoder().encode(text), (b) =>
      String.fromCharCode(b),
    ).join(""),
  );
}
// RFC 2047 encoded words stay within 75 bytes and split only between code points.
function encodedSubject(value: string) {
  const parts: string[] = [];
  let chunk = "";
  for (const char of value) {
    if (new TextEncoder().encode(chunk + char).length > 42) {
      parts.push(chunk);
      chunk = "";
    }
    chunk += char;
  }
  parts.push(chunk);
  return parts.map((part) => `=?UTF-8?B?${base64(part)}?=`).join("\r\n ");
}
export const gmailRequest: GoogleRequest = ({ to, subject, text }, account) => {
  gmailHeaders(to, subject);
  gmailText(text);
  if (!mailbox(account)) throw Error("Invalid sender.");
  const mime = [
    `From: ${account}`,
    `To: ${to}`,
    `Subject: ${encodedSubject(String(subject))}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64(text.replace(/\r\n?|\n/g, "\r\n"))
      .match(/.{1,76}/g)
      ?.join("\r\n"),
    "",
  ].join("\r\n");
  return {
    url: "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    body: {
      raw: base64(mime)
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replace(/=+$/, ""),
    },
    receipt({ id, threadId }) {
      if (
        typeof id !== "string" ||
        typeof threadId !== "string" ||
        ![id, threadId].every((v) => /^[\w-]{1,128}$/.test(v))
      )
        throw Error("Invalid Gmail receipt.");
      return { id, threadId };
    },
  };
};
