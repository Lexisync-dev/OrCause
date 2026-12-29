import { expect, test } from "bun:test";
import { definitions, ports, validateNode } from "@workflow/node-definitions";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";

const kind = "humanApproval";
const defaults = definitions[kind].defaults;
test("review questions and expiry are bounded with three distinct outcomes", () => {
  const validate = (patch) =>
    validateNode(
      { kind, id: "review", config: { ...defaults, ...patch } },
      false,
    );
  validate({});
  for (const patch of [
    { prompt: " " },
    { prompt: "x".repeat(501) },
    { amount: "0" },
    { amount: "31", unit: "days" },
    { amount: "1.2" },
    { unit: "months" },
  ])
    expect(() => validate(patch)).toThrow();
  expect(ports(kind)).toEqual(["approved", "rejected", "timeout"]);
});
test("missing decisions cannot masquerade as expiry or approval", () => {
  const inputs = [{ value: { decision: "approved" } }];
  expect(() => handlers.humanApproval({ inputs })).toThrow();
  expect(handlers.humanApproval({ inputs, approval: null })).toEqual({
    timeout: { input: inputs[0].value, decision: "timeout" },
  });
  expect(previewHandlers[kind]).toBeUndefined();
  expect(retryableKinds).not.toContain(kind);
  expect(replayableKinds).toContain(kind);
});
