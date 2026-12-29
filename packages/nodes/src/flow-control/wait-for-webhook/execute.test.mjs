import { expect, test } from "bun:test";
import { definitions, ports, validateNode } from "@workflow/node-definitions";
import {
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";

const kind = "waitForWebhook";
const defaults = definitions[kind].defaults;
const config = { ...defaults, credentialId: crypto.randomUUID() };
const validate = (settings) =>
  validateNode({ id: "callback", kind, config: settings }, false);

test("a callback requires a webhook credential and a bounded whole duration", () => {
  expect(() => validate(defaults)).toThrow("Choose a webhook secret");
  validate({ ...config, amount: "1", unit: "seconds" });
  validate({ ...config, amount: "30", unit: "days" });
  for (const amount of ["0", "1.5", "31"])
    expect(() => validate({ ...config, amount, unit: "days" })).toThrow();
  expect(() => validate({ ...config, unit: "weeks" })).toThrow();
  expect(() => validate({ ...config, onTimeout: "ignore" })).toThrow();
});

test("only routed waits have a timeout port and only recovery can replay them", () => {
  expect(ports(kind, config)).toEqual(["out"]);
  expect(ports(kind, { ...config, onTimeout: "route" })).toEqual([
    "out",
    "timeout",
  ]);
  expect(previewHandlers[kind]).toBeUndefined();
  expect(retryableKinds).not.toContain(kind);
  expect(replayableKinds).toContain(kind);
});
