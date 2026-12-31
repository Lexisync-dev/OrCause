import { expect, test } from "bun:test";
import { FinishOAuthSchema, StartOAuthSchema } from "@workflow/contracts";

test("Google selection accepts legacy requests and rejects ambiguous or foreign services", () => {
  const proof = "b".repeat(43);
  for (const [schema, extra] of [
    [StartOAuthSchema, { origin: "https://work.example" }],
    [FinishOAuthSchema, { state: proof, code: "demo" }],
  ]) {
    const valid = (selection) =>
      schema.safeParse({
        provider: "google",
        binding: proof,
        ...extra,
        ...selection,
      }).success;
    for (const selection of [
      {},
      { service: "gmail" },
      { services: ["sheets"] },
      { services: ["gmail", "sheets"] },
    ])
      expect(valid(selection)).toBe(true);
    for (const selection of [
      { services: [] },
      { services: ["gmail", "gmail"] },
      { services: ["drive"] },
      { services: ["gmail"], service: "gmail" },
      { services: ["gmail"], provider: "github" },
      { provider: "slack", service: "gmail" },
    ])
      expect(valid(selection)).toBe(false);
  }
});
