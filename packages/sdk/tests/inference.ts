import {
  createRegistry,
  defineCredential,
  defineNode,
  implementNode,
} from "../src";

const auth = defineCredential({
  type: "chat.token",
  version: 1,
  kind: "bearer",
  name: "Token",
});
const node = defineNode({
  type: "chat.send",
  version: 1,
  name: "Send",
  http: "authenticated",
  credentials: [auth],
  ports: ["out"],
  properties: [
    { key: "channel", label: "Channel", type: "string", default: "" },
    { key: "count", label: "Count", type: "integer", default: "1" },
    {
      key: "mode",
      label: "Mode",
      type: "select",
      options: { one: "One", all: "All" },
      default: "one",
    },
  ],
});
implementNode(node, async (ctx) => {
  const mode: "one" | "all" = ctx.params.mode;
  // @ts-expect-error misspelled parameter
  ctx.params.chanel;
  // @ts-expect-error no raw credentials in the execution context
  ctx.credentials;
  return {
    out: [mode, ctx.params.count.toFixed(), ctx.params.channel.toUpperCase()],
  };
});
// @ts-expect-error executor must return the declared port
implementNode(node, () => ({ wrong: true }));
// @ts-expect-error unknown credential schemes are not supported
defineCredential({ type: "x", kind: "unknown", version: 1, name: "X" });

const first = implementNode(
  defineNode({
    type: "demo",
    version: 1,
    name: "Demo",
    properties: [],
    ports: ["out"],
  }),
  () => ({ out: 1 }),
);
const second = implementNode(
  defineNode({
    type: "demo",
    version: 2,
    name: "Demo",
    properties: [
      { key: "count", type: "integer", default: "2", label: "Count" },
    ],
    ports: ["out"],
  }),
  (ctx) => ({ out: ctx.params.count }),
);
const registry = createRegistry([first, second]);
registry.resolve("demo", {}).run(
  {
    input: null,
    inputs: [],
    nodeKey: "fixture",
    attempt: 1,
    runId: "fixture",
  },
  {},
);
