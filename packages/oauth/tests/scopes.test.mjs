import { expect, test } from "bun:test";
import {
  coversScopes,
  googleServices,
  supportsOAuthAction,
} from "@workflow/types";

test("permission checks respect provider boundaries and scope direction", () => {
  expect(coversScopes("github", ["repo"], ["public_repo"])).toBe(true);
  expect(coversScopes("github", ["public_repo"], ["repo"])).toBe(false);
  expect(coversScopes("slack", ["repo"], ["public_repo"])).toBe(false);
  const gmail = { provider: "google", scopes: [googleServices.gmail] };
  expect(supportsOAuthAction(gmail, "gmailSend")).toBe(true);
  expect(supportsOAuthAction(gmail, "googleSheets")).toBe(false);
  expect(
    supportsOAuthAction({ ...gmail, provider: "github" }, "gmailSend"),
  ).toBe(false);
  expect(supportsOAuthAction(gmail, "constructor")).toBe(false);
});
