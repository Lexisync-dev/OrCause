import { expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

test("only read requests for the marketing pages bypass the production guard", async () => {
  const previous = process.env.WORKFLOW_ENV;
  process.env.WORKFLOW_ENV = "production";
  try {
    const check = async (path, method = "GET") =>
      (await proxy(new NextRequest(`http://localhost${path}`, { method })))
        .status;
    for (const path of ["/orcause", "/orcause/use-cases", "/orcause/nodes"]) {
      expect(await check(path)).toBe(200);
      expect(await check(path, "HEAD")).toBe(200);
      expect(await check(path, "POST")).toBe(401);
    }
    for (const path of [
      "/",
      "/templates?id=order-routing",
      "/builder",
      "/orcause/private",
      "/orcause/nodes/private",
      "/orcause-other",
    ]) {
      expect(await check(path)).toBe(401);
    }
  } finally {
    if (previous === undefined) delete process.env.WORKFLOW_ENV;
    else process.env.WORKFLOW_ENV = previous;
  }
});

import {
  defaultOrder,
  rules,
  simulate,
} from "../features/marketing/playground/simulation";
import { fulfillment } from "../features/marketing/templates/public-templates";
import { orderStarter } from "../features/workflow-builder/model/order-starter";

test("the public fulfillment graph and simulation follow the published starter configuration", () => {
  const draft = orderStarter();
  const template = fulfillment();
  const sample = simulate(defaultOrder);
  expect(template.nodes.length).toBe(17);
  expect(template.edges.length).toBe(21);
  expect(template.nodes.map((n) => n.id).sort()).toEqual(
    Object.keys(sample.frames).sort(),
  );
  expect(JSON.parse(draft.nodes[0].data.config.json)).toEqual(sample.order);
  for (const [id, amount] of Object.entries({
    shipping: 10000,
    standard: 795,
    gift: 350,
    review: 50000,
  })) {
    expect(Number(draft.nodes.find((n) => n.id === id).data.config.value)).toBe(
      amount,
    );
  }
  expect(rules(9999, false).shippingCents).toBe(795);
  expect(rules(10000, false).shippingCents).toBe(0);
  expect(rules(49999, true).route).toBe("fulfillment");
  expect(rules(50000, false).route).toBe("review");
});

for (const [quantity, unwrapped] of [
  [1, 3995],
  [3, 10395],
  [4, 12800],
  [15, 48000],
  [16, 51200],
  [20, 64000],
]) {
  test(`order simulation produces a receipt for ${quantity} items with and without wrapping`, () => {
    for (const giftWrap of [false, true]) {
      const result = simulate({ quantity, giftWrap });
      expect(result.total).toBe(unwrapped + (giftWrap ? 350 : 0));
      expect(result.frames.receipt.output.totalCents).toBe(result.total);
      expect(result.frames.combine.input).toHaveLength(3);
      expect(
        Object.keys(result.frames)
          .filter((id) => result.frames[id].output === null)
          .sort(),
      ).toEqual(
        [
          quantity < 4 ? "free" : "standard",
          giftWrap ? "plain" : "gift",
          quantity < 16 ? "hold" : "ready",
        ].sort(),
      );
    }
  });
}
