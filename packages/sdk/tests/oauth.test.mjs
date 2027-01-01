import { expect, test } from "bun:test";
import { acceptsActionCredential, googleServices } from "@workflow/types";
import { defineCredential, defineNode } from "../src";

test("SDK rejects cross-provider grants and action substitution", () => {
  const declaration = {
    type: "google.gmail",
    name: "Google",
    version: 1,
    kind: "googleOAuth",
    oauthAction: "gmailSend",
  };
  const credentials = [defineCredential(declaration)];
  const spec = {
    type: "gmailSend",
    name: "Email",
    version: 1,
    ports: ["out"],
    properties: [],
    http: "authenticated",
    credentials,
  };
  expect(defineNode(spec).credentials[0].oauthAction).toBe("gmailSend");
  expect(() =>
    defineCredential({ ...declaration, kind: "githubPat" }),
  ).toThrow();
  expect(() => defineNode({ ...spec, type: "googleSheets" })).toThrow();
  expect(() => defineNode({ ...spec, credentials: [] })).toThrow();
  expect(
    acceptsActionCredential("gmailSend", {
      kind: "googleOAuth",
      oauth: { provider: "google", scopes: [googleServices.sheets] },
    }),
  ).toBe(false);
  expect(acceptsActionCredential("github", { kind: "githubPat" })).toBe(true);
  expect(
    acceptsActionCredential("slackSend", {
      kind: "slackBot",
      oauth: { provider: "slack", scopes: ["channels:read"] },
    }),
  ).toBe(false);
});
