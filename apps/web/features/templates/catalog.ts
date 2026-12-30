import { starterIndex } from "../../lib/template-index";
import { example, tile, wire } from "../workflow-builder/model/graph";
import { orderStarter } from "../workflow-builder/model/order-starter";

function estimate() {
  const start = tile("manual", "estimate", 0, 0, "Project estimate");
  start.data.config.json = '{"hours":16,"hourlyRate":75}';
  const cost = tile("set", "cost", 260, 0, "Copy hours");
  cost.data.config = {
    field: "cost",
    valueMode: "expression",
    value: "{{ $json.hours }}",
  };
  const rate = tile("math", "rate", 520, 0, "Apply hourly rate");
  rate.data.config = {
    field: "cost",
    operator: "multiply",
    valueMode: "expression",
    value: "{{ $json.hourlyRate }}",
  };
  return {
    name: "Project cost",
    nodes: [start, cost, rate, tile("output", "quote", 780, 0, "Quote")],
    edges: [
      wire("estimate", "cost"),
      wire("cost", "rate"),
      wire("rate", "quote"),
    ],
  };
}
function notify(priority: boolean) {
  const send = tile(
    "slackSend",
    "notify",
    priority ? 790 : 270,
    0,
    "Notify Slack",
  );
  const graph = example();
  const start = graph.nodes[0];
  start.data.config.json = priority
    ? '{"total":240,"order":"ORD-42"}'
    : '{"message":"The daily report is ready."}';
  Object.assign(send.data.config, {
    valueMode: "expression",
    value: priority
      ? "Priority order {{ $json.order }} · total {{ $json.total }}"
      : "{{ $json.message }}",
  });
  return priority
    ? {
        name: "Priority order alert",
        nodes: [...graph.nodes, send],
        edges: [...graph.edges, wire("priority", "notify")],
      }
    : {
        name: "Slack notification",
        nodes: [start, send],
        edges: [wire("trigger", "notify")],
      };
}
export const templates = [
  {
    ...starterIndex[0],
    create: estimate,
    description:
      "Multiply estimated hours by an hourly rate using expressions.",
  },
  {
    ...starterIndex[1],
    create: example,
    description:
      "Route orders to standard or priority queues based on their total.",
  },
  {
    ...starterIndex[2],
    create: orderStarter,
    description:
      "Calculate shipping and gift wrap, merge branches and generate a receipt.",
  },
  {
    ...starterIndex[3],
    create: () => notify(false),
    description:
      "Send a message from sample JSON. Choose a Slack bot and channel in the builder.",
  },
  {
    ...starterIndex[4],
    create: () => notify(true),
    description:
      "Alert Slack only for priority orders. Choose a bot and channel before publishing.",
  },
];
