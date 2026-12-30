import { expect, test } from "bun:test";
import {
  example,
  tile,
  toDraft,
} from "../features/workflow-builder/model/graph";
import { parseTransfer, portable, remap } from "../features/workflows/transfer";

test("portable sub-workflows always require a local version selection", () => {
  const node = tile("subWorkflow", "invoke", 0, 0);
  const pin = crypto.randomUUID();
  node.data.config.versionId = pin;
  const file = portable(toDraft({ name: "Test", nodes: [node], edges: [] }));
  expect(
    parseTransfer(JSON.stringify(file)).draft.nodes[0].config.versionId,
  ).toBe("");
  file.draft.nodes[0].config.versionId = pin;
  expect(() => parseTransfer(JSON.stringify(file))).toThrow(
    "Unexpected workflow link",
  );
});

test("portable graphs keep wiring without workspace IDs or credentials", () => {
  const draft = toDraft(example());
  expect(parseTransfer(JSON.stringify(portable(draft))).draft).toEqual(draft);
  const node = tile("webhook", "hook", 0, 0);
  node.data.config.credentialId = "private-id";
  const file = JSON.stringify(
    portable({
      ...toDraft({ name: "Test", nodes: [node], edges: [] }),
      id: "private-id",
    }),
  );
  expect(file).not.toContain("private-id");
  const parsed = parseTransfer(file);
  expect(() => remap(parsed, new Map())).toThrow();
  expect(
    remap(parsed, new Map([["hook", "new"]])).nodes[0].config.credentialId,
  ).toBe("new");
  expect(() => parseTransfer(file.replace("@choose", "foreign"))).toThrow();
  expect(() => parseTransfer(file.replace("v1", "v2"))).toThrow();
});

test("a portable callback keeps the timeout route and requires a local secret", () => {
  const node = tile("waitForWebhook", "reply", 0, 0);
  const credentialId = crypto.randomUUID();
  Object.assign(node.data.config, { credentialId, onTimeout: "route" });
  const file = JSON.stringify(
    portable(toDraft({ name: "Callback", nodes: [node], edges: [] })),
  );
  expect(file).not.toContain(credentialId);
  const parsed = parseTransfer(file);
  expect(parsed.slots).toEqual(["reply"]);
  expect(() => remap(parsed, new Map())).toThrow();
  const local = crypto.randomUUID();
  const restored = remap(parsed, new Map([["reply", local]]));
  expect(restored.nodes[0].config).toEqual({
    ...node.data.config,
    credentialId: local,
  });
});

test("Slack imports require a local bot", () => {
  const node = tile("slackSend", "send", 0, 0);
  node.data.config.credentialId = crypto.randomUUID();
  const file = JSON.stringify(
    portable(toDraft({ name: "Notify", nodes: [node], edges: [] })),
  );
  expect(file).not.toContain(node.data.config.credentialId);
  const parsed = parseTransfer(file);
  expect(parsed.slots).toEqual(["send"]);
  expect(() => remap(parsed, new Map())).toThrow();
});
