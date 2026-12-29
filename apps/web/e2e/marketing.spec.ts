import { expect, test } from "@playwright/test";

test("direct and cross-page demo links open the interactive controls", async ({
  page,
}) => {
  const demo = page.getByRole("button", { name: "Run workflow" });
  await page.goto("/orcause#demo");
  await expect(demo).toBeInViewport();
  await page.reload();
  await expect(demo).toBeInViewport();
  await page.goto("/orcause/nodes");
  await page.getByRole("link", { name: "Try a workflow" }).first().click();
  await expect(demo).toBeInViewport();
});

test("scroll through the order in both directions or skip to the demo", async ({
  page,
}) => {
  await page.goto("/orcause");
  const scene = page.getByRole("region", { name: "Order fulfillment" });
  await expect(scene.getByText("A new order arrives")).toBeVisible();
  const top = await scene.evaluate(
    (el) => el.getBoundingClientRect().top + scrollY - 80,
  );
  for (const [position, label] of [
    [290, "Calculate the subtotal"],
    [530, "Follow three branches"],
    [810, "Try order fulfillment"],
    [100, "A new order arrives"],
  ] as const) {
    await page.evaluate((y) => window.scrollTo(0, y), top + position);
    await expect(scene.getByRole("heading", { name: label })).toBeVisible();
  }
  await scene.getByRole("link", { name: "Skip to demo" }).click();
  await expect(
    scene.getByRole("button", { name: "Run workflow" }),
  ).toBeInViewport();
});

test("simulate, replay, inspect the real graph and reset without workspace requests", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" || new URL(r.url()).pathname.startsWith("/api/"))
      requests.push(r.url());
  });
  await page.goto("/orcause");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Try a workflow" })
    .click();
  const scene = page.getByRole("region", { name: "Order fulfillment" });
  const quantity = scene.getByRole("slider");
  await expect(scene.locator("dl")).toContainText("$131.50");
  await quantity.press("Home");
  await scene.getByRole("checkbox").uncheck();
  await expect(scene.locator("dl")).toContainText("$39.95");
  await quantity.press("End");
  await scene.getByRole("button", { name: "Run workflow" }).click();
  await expect(scene.getByRole("status")).toContainText(
    "Complete · Manual review",
  );
  await scene.getByRole("button", { name: "Replay workflow" }).click();
  await expect(scene.getByRole("button", { name: "Running…" })).toBeDisabled();
  await expect(scene.getByRole("status")).toContainText("Complete");
  await scene.getByRole("button", { name: "Full graph" }).click();
  const graph = page.getByRole("dialog");
  await expect(graph.locator(".react-flow__node")).toHaveCount(17);
  await expect(graph.locator(".react-flow__edge")).toHaveCount(21);
  await graph.getByRole("combobox").selectOption("gift");
  await expect(graph.getByText(/Skipped\. The order/)).toBeVisible();
  await graph.getByRole("combobox").selectOption("receipt");
  await expect(graph.locator("pre").last()).toContainText("64000 cents total");
  await page.keyboard.press("Escape");
  await expect(graph).toHaveCount(0);
  await scene.getByRole("button", { name: "Reset" }).click();
  await expect(quantity).toHaveValue("4");
  await expect(scene.getByRole("checkbox")).toBeChecked();
  await expect(
    scene.getByRole("link", { name: "Open in builder" }),
  ).toHaveAttribute("href", "/builder?workflow=order-starter");
  expect(requests).toEqual([]);
});

test("edit the mapping, scrub a trace and simulate retries", async ({
  page,
}) => {
  await page.goto("/orcause#features");
  await page.getByLabel("Order ID").fill("WEB-95");
  const section = page.locator("#features");
  await section.getByRole("combobox").selectOption("2");
  await expect(section.getByLabel("Mapped JSON")).toHaveText(
    '{ "text": "WEB-95 × 2" }',
  );
  await section.getByRole("button", { name: "Simulate retries" }).click();
  await expect(section.getByLabel("Retry timeline")).toContainText("200 OK");
  await section.getByRole("slider").press("End");
  await expect(section.locator("output").last()).toHaveText("$131.50");
});
test("self-hosting commands copy the selected platform", async ({
  page,
  context,
  browserName,
}) => {
  if (browserName === "chromium")
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/orcause#self-hosting");
  for (const [name, command] of [
    ["Docker", "docker compose up -d --build --wait"],
    ["Podman", "./scripts/podman.sh"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator("#self-hosting code")).toHaveText(command);
    if (browserName === "chromium") {
      await page.getByRole("button", { name: `Copy ${name} command` }).click();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        command,
      );
    }
  }
});
test("directory searches, filters and opens a matching template", async ({
  page,
}) => {
  await page.goto("/orcause");
  await page.getByRole("link", { name: /Browse all \d+ nodes/ }).click();
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: "Node library" }),
  ).toBeVisible();
  const list = main.getByRole("listitem");
  const count = await list.count();
  expect(count).toBeGreaterThan(20);
  await main.getByRole("button", { name: "Triggers" }).click();
  const search = main.getByRole("textbox", { name: "Search nodes" });
  await search.fill("webhook");
  await expect(list).toHaveCount(1);
  await list.locator("summary").click();
  await expect(
    main.getByRole("heading", { name: "Configuration" }),
  ).toBeVisible();
  await search.fill("zz-no-results");
  await main.getByRole("button", { name: "Clear filters" }).click();
  await expect(list).toHaveCount(count);
  await main
    .locator("summary")
    .filter({ hasText: "Condition" })
    .first()
    .click();
  await main.getByRole("link", { name: "Order routing", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Order routing" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open template" }),
  ).toHaveAttribute("href", "/templates?id=order-routing");
});

test("mobile reduced motion, navigation and template inputs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/orcause");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Try a workflow" })
    .click();
  await page.getByRole("button", { name: "Run workflow" }).click();
  await expect(page.getByText("Complete · Ready to ship")).toBeVisible();
  const menu = page.getByRole("button", { name: "Navigation menu" });
  await menu.click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await page
    .getByRole("navigation", { name: "Main" })
    .getByText("Templates")
    .click();
  await page.getByRole("button", { name: "Finance" }).click();
  await page.getByRole("slider").press("ArrowRight");
  await expect(page.locator("output")).toContainText("$1275");
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByRole("button", { name: "Order fulfillment" }).click();
  await expect(page.locator("output")).toContainText("$131.50");
  await page.getByRole("slider").press("ArrowLeft");
  await expect(page.locator("output")).toContainText("$107.45");
  await expect(
    page.getByRole("link", { name: "Open template" }),
  ).toHaveAttribute("href", "/templates?id=fulfillment");
});
