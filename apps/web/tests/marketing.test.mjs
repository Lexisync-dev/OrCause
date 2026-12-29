import { expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { POST } from "../app/orcause/events/route";
import { articles } from "../features/marketing/docs/guides";
import { scenarios } from "../features/marketing/examples/scenarios";
import { pageMetadata } from "../features/marketing/metadata";
import {
  eventPath,
  guideIds,
  guides,
  logConversions,
  pages,
  publicReads,
} from "../lib/public-site";
import { proxy } from "../proxy";

test("the production guard limits public reads and only permits opt-in event posts", async () => {
  const previous = process.env.WORKFLOW_ENV;
  process.env.WORKFLOW_ENV = "production";
  try {
    const check = async (path, method = "GET") =>
      (await proxy(new NextRequest(`http://localhost${path}`, { method })))
        .status;
    for (const path of publicReads) {
      expect(await check(path)).toBe(200);
      expect(await check(path, "HEAD")).toBe(200);
      expect(await check(path, "POST")).toBe(401);
    }
    expect(await check(eventPath, "POST")).toBe(logConversions ? 200 : 401);
    const action = new NextRequest(`http://localhost${eventPath}`, {
      method: "POST",
      headers: { "next-action": "test" },
    });
    expect((await proxy(action)).status).toBe(401);
    for (const path of [
      "/",
      "/templates?id=order-routing",
      "/builder",
      "/orcause/private",
      "/orcause/docs/private",
      "/orcause/share/other",
      "/orcause/events",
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

test("the conversion collector accepts only anonymous bodyless events when enabled", async () => {
  const post = async (headers = {}, body) =>
    (
      await POST(
        new Request(`http://localhost${eventPath}`, {
          method: "POST",
          headers: {
            "sec-fetch-site": "same-origin",
            "x-orcause-page": "home",
            "x-orcause-event": "demo_started",
            ...headers,
          },
          body,
        }),
      )
    ).status;
  expect(await post()).toBe(logConversions ? 204 : 404);
  const rejected = logConversions ? 400 : 404;
  expect(await post({}, "unexpected")).toBe(rejected);
  for (const headers of [
    { "x-orcause-event": "unknown" },
    { "x-orcause-page": "unknown" },
    { "sec-fetch-site": "cross-site" },
    { "sec-gpc": "1" },
    { dnt: "1" },
    { cookie: "test=1" },
    { authorization: "placeholder" },
    { "next-action": "test" },
  ])
    expect(await post(headers)).toBe(rejected);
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

test("each guide has a page and each public page has a unique share image", () => {
  expect(Object.keys(articles).sort()).toEqual(Object.keys(guides).sort());
  for (const id of guideIds)
    expect(publicReads.has(`/orcause/docs/${id}`)).toBe(true);
  expect(new Set(pages.map((p) => p.path)).size).toBe(pages.length);
  expect(new Set(pages.map((p) => p.key)).size).toBe(pages.length);
  for (const { key, path } of pages) {
    const metadata = pageMetadata(key, "sample");
    expect(metadata.alternates.canonical.pathname).toBe(path);
    expect(metadata.openGraph.images[0].url.pathname).toBe(
      `/orcause/share/${key}`,
    );
    expect(metadata.twitter.card).toBe("summary_large_image");
  }
});
test("simulation examples route edge cases correctly", () => {
  for (const [i, threshold, low, high] of [
    [0, 12, true, false],
    [1, 500, false, true],
    [2, 60, false, true],
  ]) {
    expect(scenarios[i].matches(threshold - 1)).toBe(low);
    expect(scenarios[i].matches(threshold)).toBe(high);
  }
});
