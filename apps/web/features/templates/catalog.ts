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
function github(report: boolean) {
  const start = tile(
    "manual",
    "start",
    0,
    0,
    report ? "Incident report" : "Start",
  );
  start.data.config.json = report
    ? '{"report":"Checkout smoke test failed on staging."}'
    : "{}";
  const action = tile(
    "github",
    "github",
    270,
    0,
    report ? "Create issue" : "Read open issues",
  );
  Object.assign(
    action.data.config,
    report
      ? {
          operation: "createIssue",
          title: "Staging incident",
          valueMode: "expression",
          value: "{{ $json.report }}",
        }
      : { operation: "listIssues" },
  );
  return {
    name: starterIndex[report ? 6 : 5].name,
    nodes: [start, action],
    edges: [wire("start", "github")],
  };
}
function orderLookup(provider: "postgres" | "mysql" | "mongodb") {
  const start = tile("manual", "start", 0, 0, "Customer ID");
  start.data.config.json = '{"customerId":42}';
  const read = tile(provider, "lookup", 270, 0, "Customer orders");
  Object.assign(read.data.config, {
    ...(provider === "mongodb"
      ? {
          collection: "orders",
          projection: '{"id":1,"status":1,"_id":0}',
          sort: '{"id":-1}',
        }
      : {
          ...(provider === "mysql" ? { schema: "sales" } : {}),
          table: "orders",
          columns: "id, status",
          orderBy: "id",
          direction: "desc",
        }),
    limit: "10",
    valueMode: "mapping",
    value: JSON.stringify({
      version: 1,
      rows: [
        {
          target: "customer_id",
          source: "$json.customerId",
          transform: "copy",
        },
      ],
    }),
  });
  return {
    name: starterIndex[
      provider === "mongodb" ? 11 : provider === "mysql" ? 9 : 7
    ].name,
    nodes: [start, read],
    edges: [wire("start", "lookup")],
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
  {
    ...starterIndex[5],
    create: () => github(false),
    description:
      "Read the first page of open issues. Choose a GitHub account and repository.",
  },
  {
    ...starterIndex[6],
    create: () => github(true),
    description:
      "Turn a JSON report into a real issue. Choose a test repository and review the body before running.",
  },
  {
    ...starterIndex[7],
    create: () => orderLookup("postgres"),
    description:
      "Find the ten newest orders by ID. Choose a PostgreSQL credential and check the orders table and column names before publishing.",
  },
  {
    ...starterIndex[8],
    description:
      "Poll public.orders for new IDs and output the event. Choose a connection, publish and activate polling.",
    create: () => {
      const watch = tile("postgresTrigger", "watch", 0, 0, "Watch orders");
      watch.data.config.table = "orders";
      return {
        name: starterIndex[8].name,
        nodes: [watch, tile("output", "result", 300, 0, "Order event")],
        edges: [wire("watch", "result")],
      };
    },
  },
  {
    ...starterIndex[9],
    create: () => orderLookup("mysql"),
    description:
      "Find recent orders by customer ID. Choose a MySQL connection and check the sales.orders columns before publishing.",
  },
  {
    ...starterIndex[10],
    description:
      "Poll sales.orders for new IDs and output the event. Choose a connection, publish and activate polling.",
    create: () => {
      const watch = tile("mysqlTrigger", "watch", 0, 0, "Watch orders");
      watch.data.config.schema = "sales";
      watch.data.config.table = "orders";
      return {
        name: starterIndex[10].name,
        nodes: [watch, tile("output", "result", 300, 0, "Order event")],
        edges: [wire("watch", "result")],
      };
    },
  },
  {
    ...starterIndex[11],
    create: () => orderLookup("mongodb"),
    description:
      "Look up recent orders by customer ID. Connect MongoDB and check the orders collection before publishing.",
  },
  {
    ...starterIndex[12],
    description:
      "Start a run for every new order document. Choose a replica set connection, publish and activate the stream.",
    create: () => {
      const watch = tile("mongodbTrigger", "watch", 0, 0, "Watch orders");
      watch.data.config.collection = "orders";
      return {
        name: starterIndex[12].name,
        nodes: [watch, tile("output", "result", 300, 0, "Order event")],
        edges: [wire("watch", "result")],
      };
    },
  },
  {
    ...starterIndex[13],
    description:
      "Read order:42 from a dedicated cache. Choose a Redis connection before publishing.",
    create: () => ({
      name: starterIndex[13].name,
      nodes: [
        tile("manual", "start", 0, 0, "Start"),
        tile("redis", "cache", 300, 0, "Read cache"),
      ],
      edges: [wire("start", "cache")],
    }),
  },
  {
    ...starterIndex[14],
    description: "Consume new entries from the orders stream after activation.",
    create: () => {
      const watch = tile("redisTrigger", "watch", 0, 0, "Watch orders");
      watch.data.config.key = "orders";
      return {
        name: starterIndex[14].name,
        nodes: [watch, tile("output", "result", 300, 0, "Event")],
        edges: [wire("watch", "result")],
      };
    },
  },
  {
    ...starterIndex[15],
    description:
      "Receive signed content updates. Set an optional page ID, publish and activate the Notion subscription.",
    create: () => ({
      name: starterIndex[15].name,
      nodes: [
        tile("notionTrigger", "watch", 0, 0, "Page edited"),
        tile("output", "result", 300, 0, "Page event"),
      ],
      edges: [wire("watch", "result")],
    }),
  },
];
