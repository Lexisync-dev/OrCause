import { expect, type Page, test } from "@playwright/test";

async function settledTile(page: Page, id: string) {
  const tile = page.locator(`.react-flow__node[data-id="${id}"]`);
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
  // The initial ResizeObserver fit can move a tile after its edges appear.
  // Check its screen position across the resize debounce before pointer input.
  let previous = "";
  await expect
    .poll(
      async () => {
        const box = await tile.boundingBox();
        const position = JSON.stringify(box);
        const settled = !!box && position === previous;
        previous = position;
        return settled;
      },
      { intervals: [250] },
    )
    .toBe(true);
  return tile;
}

async function focusCanvas(page: Page) {
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
  await page.keyboard.press("Control+k");
  const search = page.getByPlaceholder("Find nodes, actions or workflows…");
  await search.fill("Focus canvas");
  await search.press("Enter");
  await expect(search).toBeHidden();
  await expect(page.locator("#results")).toBeHidden();
}

async function editTile(page: Page, id: string, name: string) {
  const tile = await settledTile(page, id);
  await tile.getByText(name, { exact: true }).dblclick();
  await expect(
    page
      .getByRole("dialog", { name: "Node editor" })
      .getByLabel("Node name", { exact: true }),
  ).toHaveValue(name);
}

test.beforeEach(async ({ page }) => {
  if (!process.env.WORKFLOW_E2E)
    throw Error("Use the isolated workspace test script.");
  await page.goto("/templates");
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: "Project cost" }),
  ).toBeVisible();
});
test("step on a worker and compare two runs", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "Project cost", exact: true }),
    })
    .getByRole("button", { name: "Use template", exact: true })
    .click();
  await page.waitForURL(/workflow=[0-9a-f-]{36}/);
  const workflowId = new URL(page.url()).searchParams.get("workflow");
  await button("Navigate canvas").click();
  const find = page.getByRole("combobox", { name: "Find node" });
  await find.fill("Copy hours");
  await page.getByRole("option", { name: /Copy hours/ }).click();
  await button("Debug workflow").click();
  const debuggerDialog = page.getByRole("dialog", {
    name: "Workflow debugger",
  });
  const cost = debuggerDialog.getByRole("checkbox", { name: /Copy hours/ });
  await cost.check();
  await expect(button("Run with 1 selected")).toHaveCount(0);
  await button("Apply breakpoints").click();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await expect(button("Run workflow")).toBeEnabled();
  await button("Debug workflow").click();
  await expect(cost).toBeChecked();
  await button("Run with 1 selected").click();
  await expect(
    page.getByText("Paused before cost", { exact: true }),
  ).toBeVisible();
  await button("Step over").click();
  await expect(
    page.getByText("Paused before rate", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Watch at").fill("{{ $json.cost }}");
  await expect(page.getByText("16", { exact: true }).first()).toBeVisible();
  await button("Add watch").click();
  await expect(page.getByLabel("Watch at")).toHaveCount(2);
  await button("Continue").click();
  await expect(button("Run workflow")).toBeEnabled();
  await button("Run workflow").click();
  await expect(page.getByText(/"cost": 1200/).first()).toBeVisible();
  const search = page.getByRole("searchbox", {
    name: "Search workflow output",
  });
  await search.fill("cost");
  await expect(
    page.getByRole("region", { name: "Matching fields" }).first(),
  ).toContainText("1200");
  await page.goto("/dependencies");
  await page.getByLabel("Search dependencies").fill("Project cost");
  await expect(
    page.getByRole("button", { name: "Project cost" }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: /Open notifications/ }).click();
  await expect(
    page.getByRole("dialog").getByText("Project cost").first(),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/notifications");
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByText("Unread (0)", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Unread (0)", { exact: true })).toBeVisible();
  // Other specs leave completed runs in the same workspace. Only this
  // workflow's debug and normal runs can be compared with each other.
  await page.goto(`/executions?workflowId=${workflowId}`);
  const compare = button("Compare");
  await expect(compare).toHaveCount(2);
  await compare.first().click();
  await expect(button("Baseline")).toBeVisible();
  await expect(compare).toBeEnabled();
  await compare.click();
  await expect(
    page.getByRole("dialog", { name: "Compare executions" }),
  ).toContainText("0 path differences");
});
test("commands, responsive settings and persistent preferences", async ({
  page,
}) => {
  await page.keyboard.press("Control+k");
  const input = page.getByPlaceholder("Find actions or workflows…");
  await input.fill("Settings");
  await input.press("Enter");
  await page.getByRole("link", { name: "Keyboard shortcuts" }).click();
  await page.getByRole("combobox", { name: "Command shortcut" }).click();
  await page.getByRole("option", { name: / J$/i }).click();
  await page.reload();
  await expect(
    page.getByRole("combobox", { name: "Command shortcut" }),
  ).toContainText(/ J$/i);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("main")).toHaveScreenshot("settings-mobile.png");
  await page.keyboard.press("Control+j");
  await expect(input).toBeVisible();
});

test("a named fixture can be pinned and cleared in the expanded editor", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Use template" }).first().click();
  await editTile(page, "cost", "Copy hours");
  const editor = page.getByRole("dialog", { name: "Node editor" });
  await editor.getByText(/Test fixtures ·/).click();
  await editor.getByLabel("Fixture name").fill("Weekend estimate");
  await editor
    .getByLabel("Output by port", { exact: false })
    .fill('{"out":{"cost":1234}}');
  await editor.getByRole("button", { name: "Save and pin" }).click();
  await expect(
    editor.getByRole("button", { name: "Unpin output" }),
  ).toBeVisible();
  await expect(editor.getByText("1234", { exact: true })).toBeVisible();
  await editor.getByRole("button", { name: "Clear all pins" }).click();
  await expect(
    editor.getByRole("button", { name: "Unpin output" }),
  ).toHaveCount(0);
  await expect(
    editor.getByRole("button", { name: "Weekend estimate" }),
  ).toBeVisible();
});

test("lazy expression editor maps sample fields and commits only on Apply", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Use template" }).first().click();
  await editTile(page, "cost", "Copy hours");
  const node = page.getByRole("dialog", { name: "Node editor" });
  const open = node.getByRole("button", { name: "Expand editor" });
  await open.click();
  const studio = page.getByRole("dialog", { name: "Edit expression" });
  const preview = studio.locator("pre[aria-live]");
  await expect(preview).toHaveText("16");
  expect(
    await studio.locator(".cm-editor").evaluate((el) => el.clientHeight),
  ).toBeLessThan(112);
  const code = studio.locator(".cm-content");
  await code.click();
  await page.keyboard.press("Control+a");
  await studio
    .getByRole("button", { name: "Insert $json.hourlyRate", exact: true })
    .click();
  await expect(preview).toHaveText("75");
  await page.keyboard.press("Escape");
  await expect(studio).toBeHidden();
  await expect(open).toBeFocused();
  await expect(node.locator("#setting-value")).toHaveValue("{{ $json.hours }}");
  await open.click();
  await code.click();
  await page.keyboard.press("Control+a");
  await studio
    .getByRole("button", { name: "Insert $json.hourlyRate", exact: true })
    .click();
  await studio.getByRole("button", { name: "Apply expression" }).click();
  await expect(node.locator("#setting-value")).toHaveValue(
    "{{ $json.hourlyRate }}",
  );
});

test("shared controls, theme persistence and the token explorer", async ({
  page,
}) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search workflows" });
  await expect(search).toHaveCSS("height", "36px");
  await expect(search).toHaveCSS("font-family", /^Arial,/);
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(page.getByLabel("Workflow status")).toHaveCSS("height", "36px");
  await expect(page.getByRole("link", { name: "New workflow" })).toHaveCSS(
    "height",
    "36px",
  );
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.goto("/design-system");
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const tokens = page.getByRole("region", { name: "Design tokens" });
  await expect(
    tokens.getByText("Lexisync Dark", { exact: true }),
  ).toBeVisible();
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(9, 9, 11)",
  );
  await tokens.getByRole("button", { name: "Spacing" }).click();
  await expect(tokens.getByText("24px", { exact: true })).toBeVisible();
  await page
    .getByLabel("Search components", { exact: true })
    .fill("PageControls");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.getByText("Page 2 of 3")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/design-system", "/", "/executions", "/settings"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      path,
    ).toBeLessThanOrEqual(390);
  }
});

test("palette shows descriptions on hover and keyboard focus without moving rows", async ({
  page,
}) => {
  await page.goto("/builder");
  const handle = page.getByLabel("Resize node palette");
  await handle.hover();
  await page.mouse.down();
  await page.mouse.move(340, 300, { steps: 8 });
  await page.mouse.up();
  const palette = page.getByRole("region", { name: "Node palette" });
  await expect
    .poll(() => palette.evaluate((el) => el.clientWidth))
    .toBeGreaterThan(270);
  const manual = palette.getByRole("button", {
    name: "Add Manual trigger",
    exact: true,
  });
  const tooltip = page.getByRole("tooltip");
  await expect(manual).toHaveText("Manual trigger");
  await expect(tooltip).toBeHidden();
  const size = await manual.boundingBox();
  await manual.hover();
  await expect(tooltip).toHaveText("Start with JSON");
  expect(await manual.boundingBox()).toEqual(size);
  const favorite = palette.getByRole("button", {
    name: "Favorite Manual trigger",
  });
  const star = await favorite.boundingBox();
  const tip = await tooltip.boundingBox();
  if (!star || !tip) throw Error("Missing palette controls");
  expect(tip.x).toBeGreaterThan(star.x + star.width);
  const search = palette.getByRole("textbox", { name: "Search nodes" });
  await search.hover();
  await expect(tooltip).toBeHidden();
  await search.fill("Start with JSON");
  await palette.getByRole("button", { name: "Clear search" }).press("Tab");
  await expect(manual).toBeFocused();
  await expect(tooltip).toHaveText("Start with JSON");
});

test("focus hides side panels without losing layout or the selected node", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1018, height: 716 });
  await page.goto("/builder");
  const panels = page
    .locator("header")
    .getByRole("group", { name: "Builder panels" });
  await expect(
    panels.getByRole("button", { name: "Fullscreen" }),
  ).toBeVisible();
  await expect(
    panels.getByRole("button", { name: "Canvas focus mode" }),
  ).toHaveCount(0);
  const inspector = page.getByRole("region", {
    name: "Inspector",
    exact: true,
  });
  await expect(inspector).toBeVisible();
  const width = await inspector.evaluate((el) => el.clientWidth);
  await focusCanvas(page);
  await expect(inspector).toBeHidden();
  await expect(page.locator("#results")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(inspector).toBeVisible();
  expect(await inspector.evaluate((el) => el.clientWidth)).toBe(width);
  await page.getByRole("button", { name: "Reset panel layout" }).click();
  await expect(page.getByLabel("Node name", { exact: true })).toHaveValue(
    "Check total",
  );
});

test("workflow action icons explain disabled states and the canvas navigator stays reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1272, height: 894 });
  await page.goto("/builder");
  await settledTile(page, "check");
  const header = page.locator("header").first();
  for (const [name, hint] of [
    ["Test workflow", "Test workflow without a worker"],
    ["Save workflow", "Save workflow"],
    ["Publish workflow", "Save changes before publishing"],
    ["Debug workflow", "Set breakpoints now. Save and publish to debug."],
    ["Run workflow", "Save and publish before running"],
  ] as const) {
    const action = header.getByRole("button", { name, exact: true });
    await expect(action).toHaveText("");
    await expect(action.locator("svg")).toBeVisible();
    await action.hover();
    await expect(
      page.getByRole("tooltip", { name: hint, exact: true }),
    ).toBeVisible();
  }
  for (const [label, x] of [
    ["Resize node palette", 390],
    ["Resize inspector", 856],
  ] as const) {
    await page.getByLabel(label).hover();
    await page.mouse.down();
    await page.mouse.move(x, 300, { steps: 6 });
    await page.mouse.up();
  }
  const nav = page.getByRole("button", { name: "Navigate canvas" });
  await expect(nav.locator("svg")).toBeVisible();
  await nav.click({ position: { x: 16, y: 16 } });
  const find = page.getByRole("combobox", { name: "Find node" });
  await expect(find).toBeFocused();
  await find.fill("priority");
  await page
    .getByRole("dialog", { name: "Navigate canvas" })
    .getByRole("option", { name: /Priority order/ })
    .click();
  await expect(find).toBeHidden();
  await nav.press("Enter");
  await expect(find).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(nav).toBeFocused();
});

test("builder switches value modes and navigates animated views by keyboard", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/builder");
  await settledTile(page, "check");
  const triggers = page.getByRole("button", { name: /^Triggers/ });
  await triggers.click();
  const manual = page.getByRole("button", {
    name: "Add Manual trigger",
    exact: true,
  });
  await expect(manual).toBeHidden();
  await triggers.click();
  await expect(manual).toBeVisible();

  await page.getByRole("button", { name: "Navigate canvas" }).click();
  const nav = page.getByRole("tablist", { name: "Canvas navigation" });
  await nav.getByRole("tab", { name: "Nodes" }).press("ArrowRight");
  await expect(nav.getByRole("tab", { name: "View" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(nav.locator('[data-slot="tab-indicator"]')).toHaveCount(1);
  await page.keyboard.press("Escape");

  const mode = page.getByRole("combobox", { name: "Value mode" });
  await expect(mode).toHaveText("Fixed");
  await mode.click();
  await page.getByRole("option", { name: "Expression", exact: true }).click();
  const preview = page.getByRole("region", { name: "Expression preview" });
  await expect(preview).toBeVisible();
  await expect(
    preview.getByRole("combobox", { name: "Preview source" }),
  ).toBeVisible();
  const expression = page.locator("#setting-value");
  await expect(expression).toHaveValue("150");
  await expect(expression).toHaveCSS("resize", "none");
  const height = await expression.evaluate((el) => el.clientHeight);
  await expression.fill("{{ $json.total }}\n".repeat(8));
  await expect
    .poll(() => expression.evaluate((el) => el.clientHeight))
    .toBeGreaterThan(height);
  await expression.fill("150");
  await expect
    .poll(() => expression.evaluate((el) => el.clientHeight))
    .toBe(height);
  await mode.click();
  await page.getByRole("option", { name: "Fixed", exact: true }).click();
  await expect(preview).toBeHidden();
  await page
    .getByRole("button", { name: "Test workflow", exact: true })
    .click();
  const results = page.getByRole("tablist", { name: "Result views" });
  await expect(results).toHaveAttribute("data-variant", "line");
  await expect(
    page.getByRole("tablist", { name: "workflow output format" }),
  ).toHaveAttribute("data-variant", "default");
  await results.getByRole("tab", { name: /Steps/ }).click();
  await expect(results.getByRole("tab", { name: /Steps/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(results.locator('[data-slot="tab-indicator"]')).toHaveCount(1);
});

test("canvas navigator keeps search in place while scrolling a long workflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 815, height: 573 });
  await page.goto("/builder?workflow=order-starter");
  const trigger = page.getByRole("button", { name: "Navigate canvas" });
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Navigate canvas" });
  const search = panel.getByRole("combobox", { name: "Find node" });
  await expect(search).toBeFocused();
  const list = panel.getByRole("listbox");
  const rows = list.getByRole("option");
  await expect(rows).toHaveCount(17);
  await expect(rows.first().locator("svg[data-kind]")).toBeVisible();
  const heights = await rows.evaluateAll((items) =>
    items.map((el) => el.clientHeight),
  );
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(36);
  expect(new Set(heights).size).toBe(1);
  // Let the popover finish scaling before comparing positions.
  await panel.evaluate(async (el) => {
    await Promise.all(
      el.getAnimations().map((animation) => animation.finished),
    );
  });
  const searchTop = () =>
    search.evaluate((el) => el.getBoundingClientRect().top);
  const position = await searchTop();
  await rows.last().scrollIntoViewIfNeeded();
  await expect
    .poll(() => list.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(Math.abs((await searchTop()) - position)).toBeLessThan(1);
  expect(
    await panel.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
    ),
  ).toBe(true);
  await search.fill("missing-node");
  await expect(panel.getByText("No matching nodes")).toBeVisible();
  await search.fill("freight");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Add shipping");
  await search.fill("Math");
  await expect(rows).toHaveCount(3);
  await search.press("ArrowDown");
  await expect(rows.nth(1)).toHaveAttribute("aria-selected", "true");
  await search.press("Enter");
  await expect(panel).toBeHidden();
  await trigger.click();
  await expect(search).toHaveValue("");
  await panel.getByRole("tab", { name: "Bookmarks" }).click();
  await expect(list).toBeHidden();
  const bookmark = panel.getByLabel("Bookmark name");
  await bookmark.fill("Shipping");
  await bookmark.press("Enter");
  await panel.getByRole("button", { name: /^Shipping/ }).click();
  await expect(panel).toBeHidden();
  await trigger.click();
  await panel.getByRole("tab", { name: "Bookmarks" }).click();
  await panel.getByRole("button", { name: "Remove Shipping" }).click();
  await expect(panel.getByText(/Save your current position/)).toBeVisible();
});

test("canvas controls explain actions, shortcuts and snapping on hover and focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 815, height: 573 });
  await page.goto("/builder");
  await settledTile(page, "check");
  for (const [name, text] of [
    ["Undo", /Undo .*Z/],
    ["Redo", /Redo .*Shift/],
    ["Auto-layout", /Auto-layout .*Shift/],
    ["Add sticky note", "Add sticky note"],
    ["Snap to nodes", /Hold Alt to bypass/],
    ["Editor shortcuts", "Editor shortcuts"],
    ["Zoom out", "Zoom out"],
    ["Zoom in", "Zoom in"],
    ["Fit workflow", "Fit workflow"],
  ] as const) {
    await page.getByRole("button", { name, exact: true }).hover();
    await expect(page.getByRole("tooltip", { name: text })).toBeVisible();
  }
  const magnet = page.getByRole("button", { name: "Snap to nodes" });
  await magnet.click();
  await page.mouse.move(0, 0);
  await page
    .getByRole("button", { name: "Editor shortcuts" })
    .press("Shift+Tab");
  await expect(magnet).toBeFocused();
  await expect(
    page.getByRole("tooltip", { name: /Click to enable/ }),
  ).toBeVisible();
  await magnet.press("Enter");
  await expect(magnet).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Zoom options", exact: false })
    .click();
  await expect(
    page.getByRole("menuitem", { name: "Fit workflow" }),
  ).toBeVisible();
});

test("publish review previews the graph and run details stay on demand", async ({
  page,
}) => {
  await page.setViewportSize({ width: 815, height: 573 });
  await page.goto("/builder?workflow=order-starter");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Toggle color theme").click();
  await button("Save workflow").click();
  await button("Publish workflow").click();
  const review = page.getByRole("dialog", { name: "Publish version 1?" });
  await expect(review.getByText("Graph checks passed")).toBeVisible();
  const icons = review.locator("svg[data-kind]");
  await expect(icons).toHaveCount(17);
  expect(
    await icons.evaluateAll((items) =>
      items.every((icon) => {
        const box = icon.getBoundingClientRect();
        const tile =
          icon.parentElement?.previousElementSibling?.getBoundingClientRect();
        return (
          tile &&
          box.width > 0 &&
          box.left >= tile.left &&
          box.right <= tile.right &&
          box.top >= tile.top &&
          box.bottom <= tile.bottom
        );
      }),
    ),
  ).toBe(true);
  await expect(review).toContainText("17 nodes · 21 connections");
  await page.setViewportSize({ width: 360, height: 540 });
  await expect(button("Publish version 1")).toBeInViewport();
  expect(await review.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.setViewportSize({ width: 815, height: 573 });
  await review.getByRole("button", { name: "Cancel" }).click();
  await expect(button("Run workflow")).toBeDisabled();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await button("Run workflow").click();
  await expect(button("Run workflow")).toBeEnabled();
  await page.getByRole("tab", { name: "Logs", exact: true }).click();
  const row = page
    .getByRole("navigation", { name: "Workflow runs" })
    .getByRole("button", { name: /succeeded/ })
    .first();
  await expect(row).toBeVisible();
  await expect(row).toHaveText(/\d+:\d+:\d+/);
  await expect(row).not.toHaveText(/succeeded|v1|ms/i);
  await row.hover();
  const tooltip = page.getByRole("tooltip");
  await expect(page.getByRole("tooltip", { name: /succeeded/i })).toBeVisible();
  await expect(tooltip).toContainText("v1");
  await page.mouse.move(0, 0);
  await expect(tooltip).toHaveCount(0);
  await row.focus();
  await expect(tooltip).toContainText("Run");
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
});

test("the execution underline stays in the tab strip as the panel expands", async ({
  page,
}) => {
  await page.setViewportSize({ width: 815, height: 573 });
  await page.goto("/builder");
  await settledTile(page, "check");
  const tabs = page.getByRole("tablist", { name: "Execution views" });
  await tabs.getByRole("tab", { name: "Logs" }).click();
  const selected = tabs.getByRole("tab", { selected: true });
  const marker = selected.locator(':scope > span[aria-hidden="true"]');
  await expect(marker).toBeVisible();
  expect(
    await marker.evaluate((el) => {
      const line = el.getBoundingClientRect();
      const tab = el.parentElement?.getBoundingClientRect();
      return tab && line.top >= tab.top - 1 && line.bottom <= tab.bottom + 1;
    }),
  ).toBe(true);
  await selected.press("ArrowRight");
  await expect(
    tabs.getByRole("tab", { name: "Traces", selected: true }),
  ).toBeFocused();
  await expect
    .poll(() => marker.evaluate((el) => getComputedStyle(el).transform))
    .toBe("none");
});

test("reduced motion skips drawing and run selection movement", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/builder?workflow=order-starter");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Save workflow").click();
  await button("Publish workflow").click();
  const edges = page
    .getByRole("dialog", { name: "Publish version 1?" })
    .locator("svg:has(svg[data-kind]) > path");
  await expect(edges).toHaveCount(21);
  expect(
    await edges.evaluateAll((paths) =>
      paths.every(
        (el) => parseFloat(getComputedStyle(el).strokeDasharray) === 1,
      ),
    ),
  ).toBe(true);
  await button("Publish version 1").click();
  for (let i = 0; i < 2; i++) {
    await button("Run workflow").click();
    await expect(button("Run workflow")).toBeEnabled();
  }
  await page.getByRole("tab", { name: "Logs", exact: true }).click();
  const runs = page.getByRole("navigation", { name: "Workflow runs" });
  await expect(runs.getByRole("button", { name: /succeeded/ })).toHaveCount(2);
  const previous = runs.getByRole("button", { name: /succeeded/ }).nth(1);
  await previous.click();
  await expect(previous).toHaveAttribute("aria-pressed", "true");
  const marker = previous.locator(':scope > span[aria-hidden="true"]');
  await expect(marker).toBeVisible();
  expect(await marker.evaluate((el) => getComputedStyle(el).transform)).toBe(
    "none",
  );
});

test("canvas motion leaves ports fixed and follows only traversed edges", async ({
  page,
}) => {
  await page.goto("/builder");
  const tile = await settledTile(page, "trigger");
  const port = tile.locator(".react-flow__handle-right");
  const icon = tile.locator("svg[data-kind]");
  const width = () => icon.evaluate((el) => el.getBoundingClientRect().width);
  const size = await width();
  const anchor = await port.boundingBox();
  await icon.hover();
  await expect.poll(width).toBeGreaterThan(size);
  expect(await port.boundingBox()).toEqual(anchor);
  await page
    .getByRole("button", { name: "Test workflow", exact: true })
    .click();
  await expect(tile.locator('[data-state="succeeded"]')).toBeVisible();
  const signals = page.locator('path[data-route="succeeded"]');
  await expect(signals).toHaveCount(2);
  await expect(page.locator('[data-route="skipped"]')).toHaveCount(0);
  await expect
    .poll(() =>
      signals.evaluateAll((paths) =>
        paths.every(
          (path) =>
            path.getAttribute("d") ===
              path.parentElement
                ?.querySelector("[data-drop-edge]")
                ?.getAttribute("d") &&
            getComputedStyle(path).pointerEvents === "none" &&
            parseFloat(getComputedStyle(path).strokeDashoffset) === -1 &&
            getComputedStyle(path).opacity === "0",
        ),
      ),
    )
    .toBe(true);
});

test("reduced motion preserves canvas status without scaling icons or drawing pulses", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/builder");
  const tile = await settledTile(page, "check");
  const icon = tile.locator("svg[data-kind]");
  await icon.hover();
  await expect(icon.locator("..")).toHaveCSS("transform", "none");
  await page
    .getByRole("button", { name: "Test workflow", exact: true })
    .click();
  await expect(tile.locator('[data-state="succeeded"]')).toBeVisible();
  await expect(page.locator(".react-flow__edge-path")).toHaveCount(3);
  await expect(page.locator("path[data-route]")).toHaveCount(0);
  const results = page.getByRole("tablist", { name: "Result views" });
  await results.getByRole("tab", { name: /Steps/ }).click();
  await expect(results.locator('[data-slot="tab-indicator"]')).toHaveCount(0);
  await expect(
    tile.locator('div[data-kind] > span[aria-hidden="true"]'),
  ).toHaveCount(0);
});

test("builder panels reverse interrupted exits and restore their sizes", async ({
  page,
}) => {
  await page.goto("/builder");
  await settledTile(page, "check");
  for (const [id, name] of [
    ["palette", "Nodes"],
    ["inspector", "Inspector"],
    ["results", "Execution results"],
  ] as const) {
    const toggle = page.getByRole("button", { name, exact: true });
    const panel = page.locator(`#${id}`);
    const size = () =>
      panel.evaluate((el) => [el.clientWidth, el.clientHeight]);
    const before = await size();
    await toggle.click();
    await expect(panel).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.dblclick();
    await expect.poll(size).toEqual(before);
    await expect(panel.locator(":scope > div > div").first()).toHaveCSS(
      "opacity",
      "1",
    );
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
  }
});

test("plain panel dividers still resize with the mouse and keyboard", async ({
  page,
}) => {
  await page.goto("/builder");
  await settledTile(page, "check");
  for (const name of [
    "Resize node palette",
    "Resize inspector",
    "Resize execution results",
  ]) {
    const divider = page.getByRole("separator", { name });
    await expect(divider).toBeVisible();
    await expect(divider.locator("svg")).toHaveCount(0);
  }
  await page.setViewportSize({ width: 815, height: 573 });
  const divider = page.getByRole("separator", {
    name: "Resize execution results",
  });
  await expect(page.getByLabel("Resize inspector")).toBeHidden();
  const top = () => divider.evaluate((el) => el.getBoundingClientRect().top);
  await divider.hover();
  const initial = await top();
  await page.mouse.down();
  await page.mouse.move(403, initial - 40, { steps: 8 });
  await page.mouse.up();
  await expect.poll(top).toBeLessThan(initial - 20);
  const resized = await top();
  await divider.press("ArrowDown");
  await expect.poll(top).toBeGreaterThan(resized);
});

test("execution tabs show icon labels on hover and keyboard focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1272, height: 894 });
  await page.goto("/builder");
  await settledTile(page, "check");
  const views = page.getByRole("tablist", { name: "Execution views" });
  const tip = page.getByRole("tooltip");
  for (const name of [
    "Execution results",
    "History",
    "Logs",
    "Traces",
    "Metrics",
  ]) {
    const tab = views.getByRole("tab", { name, exact: true });
    await expect(tab).toHaveText("");
    await expect(tab.locator("svg")).toBeVisible();
    await tab.hover();
    await expect(
      page.getByRole("tooltip", { name, exact: true }),
    ).toBeVisible();
  }
  await page.mouse.move(0, 0);
  await expect(tip).toHaveCount(0);
  await views
    .getByRole("tab", { name: "Execution results" })
    .press("ArrowRight");
  await expect(
    views.getByRole("tab", { name: "History", selected: true }),
  ).toBeFocused();
  await expect(
    page.getByRole("tooltip", { name: "History", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
});

test("dark canvas stays distinct from the palette without a corner attribution", async ({
  page,
}) => {
  await page.goto("/builder");
  await settledTile(page, "check");
  await expect(page.locator(".react-flow__attribution")).toHaveCount(0);
  const surface = page.locator(".react-flow__background");
  const palette = page.getByRole("region", { name: "Node palette" });
  const light = await surface.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  const panel = await palette.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await expect(surface).not.toHaveCSS("background-color", light);
  await expect(surface).not.toHaveCSS("background-color", panel);
});

test("canvas names sit below centered icons and handles align with the icon face", async ({
  page,
}) => {
  await page.goto("/builder");
  await settledTile(page, "check");
  const tiles = page.locator(".react-flow__node");
  await expect(tiles).toHaveCount(4);
  for (const tile of await tiles.all()) {
    const face = await tile.locator("div[data-kind]").boundingBox();
    const icon = await tile.locator("svg[data-kind]").boundingBox();
    const name = await tile.locator("strong").boundingBox();
    if (!face || !icon || !name) throw Error("Missing canvas tile content");
    const x = face.x + face.width / 2;
    const y = face.y + face.height / 2;
    expect(Math.abs(icon.x + icon.width / 2 - x)).toBeLessThan(1);
    expect(Math.abs(icon.y + icon.height / 2 - y)).toBeLessThan(1);
    expect(Math.abs(name.x + name.width / 2 - x)).toBeLessThan(1);
    expect(name.y).toBeGreaterThan(face.y + face.height);
    const handles = tile.locator(".react-flow__handle-right");
    if ((await handles.count()) === 1) {
      const handle = await handles.boundingBox();
      if (!handle) throw Error("Missing output handle");
      expect(Math.abs(handle.y + handle.height / 2 - y)).toBeLessThan(1);
    }
  }
});

test("extend a branch on empty canvas and undo the entire gesture", async ({
  page,
}) => {
  await page.goto("/builder");
  await focusCanvas(page);
  await page.getByRole("button", { name: "Zoom out", exact: true }).click();
  const standard = await settledTile(page, "standard");
  const handle = standard.locator(".react-flow__handle-right");
  const box = await page.locator(".react-flow__pane").boundingBox();
  if (!box) throw Error("Expected a canvas");
  await handle.hover();
  await page.mouse.down();
  try {
    await page.mouse.move(box.x + box.width * 0.87, box.y + box.height * 0.48, {
      steps: 12,
    });
    await expect(page.locator('g[data-validity="pending"]')).toBeVisible();
  } finally {
    await page.mouse.up();
  }
  const picker = page.getByPlaceholder("Search nodes and ports…");
  await expect(picker).toBeVisible();
  await picker.fill("Math");
  const item = page.getByRole("option", { name: "Math", exact: true });
  await expect(item).toBeVisible();
  await item.click();
  await expect(page.locator(".react-flow__node")).toHaveCount(5);
  await expect(
    page.locator('[data-drop-edge^="standard:out:"]'),
  ).toBeAttached();
  await expect(page.locator(".react-flow__edge")).toHaveCount(4);
  await page.keyboard.press("Control+z");
  await expect(page.locator('[data-drop-edge^="standard:out:"]')).toHaveCount(
    0,
  );
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
});

test("reconnect a selected edge from Yes to No and undo", async ({ page }) => {
  await page.goto("/builder");
  await focusCanvas(page);
  const old = page.locator('[data-drop-edge="check:yes:priority"]');
  await expect(old).toBeAttached();
  const point = await old.evaluate((element) => {
    const path = element as SVGPathElement;
    const p = path
      .getPointAtLength(path.getTotalLength() * 0.25)
      .matrixTransform(path.getScreenCTM() ?? undefined);
    return { x: p.x, y: p.y };
  });
  await page.mouse.click(point.x, point.y);
  const anchor = page.locator(
    ".react-flow__edge.selected .react-flow__edgeupdater-source",
  );
  const handle = page.locator(
    '.react-flow__node[data-id="check"] [data-handleid="no"]',
  );
  await anchor.hover();
  await page.mouse.down();
  const box = await handle.boundingBox();
  if (!box) throw Error("No branch handle");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
    steps: 12,
  });
  await page.mouse.up();
  await expect(
    page.locator('[data-drop-edge="check:no:priority"]'),
  ).toBeAttached();
  await page.keyboard.press("Control+z");
  await expect(old).toBeAttached();
});

test("inspector follows branch links and finds fields without losing edits", async ({
  page,
}) => {
  await page.goto("/builder");
  await settledTile(page, "check");
  const panel = page.getByRole("region", { name: "Inspector", exact: true });
  const name = panel.getByLabel("Node name", { exact: true });
  const field = panel.locator("#setting-field");
  const tab = (name: string) => panel.getByRole("tab", { name, exact: true });
  await field.fill("amount");
  await tab("Settings").click();
  await panel.getByRole("switch", { name: "Breakpoint" }).click();
  await expect(
    page.getByRole("button", { name: "Breakpoint on Check total" }),
  ).toHaveAttribute("aria-pressed", "true");
  await tab("Links").click();
  await expect(
    panel.getByRole("button", { name: /Standard order No/ }),
  ).toBeVisible();
  await panel.getByRole("button", { name: /Priority order Yes/ }).click();
  await expect(name).toHaveValue("Priority order");
  await expect(tab("Parameters")).toHaveAttribute("aria-selected", "true");
  await tab("Links").click();
  await panel.getByRole("button", { name: /Check total Yes/ }).click();
  await tab("Settings").click();
  await panel.getByRole("button", { name: "Find parameter" }).click();
  await page.getByPlaceholder("Find parameter…").fill("Field");
  await page.keyboard.press("Enter");
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("amount");
  await page
    .getByRole("button", { name: "Debug workflow", exact: true })
    .click();
  await expect(
    page.getByRole("checkbox", { name: /Check total/ }),
  ).toBeChecked();
});

test("inspector drawer switches nodes without closing on a small screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 815, height: 573 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/builder");
  await page.getByRole("button", { name: "Inspector", exact: true }).click();
  const panel = page.getByRole("region", { name: "Inspector", exact: true });
  const button = (name: string) =>
    panel.getByRole("button", { name, exact: true });
  const name = panel.getByLabel("Node name", { exact: true });
  await button("Previous node").click();
  await expect(name).toHaveValue("Manual trigger");
  await expect(button("Previous node")).toBeDisabled();
  await button("Next node").click();
  await expect(name).toHaveValue("Check total");
  await button("Switch node").click();
  await page.getByRole("combobox", { name: "Find node" }).fill("standard");
  await page.keyboard.press("Enter");
  await expect(name).toHaveValue("Standard order");
  await expect(button("Next node")).toBeDisabled();
  await page.setViewportSize({ width: 320, height: 568 });
  await panel.getByRole("tab", { name: "Settings" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    panel.getByRole("tab", { name: "Links", selected: true }),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: /Check total No/ }),
  ).toBeVisible();
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await expect(button("Switch node")).toBeInViewport();
});

test("webhook toolbar opens the trigger inspector on Settings", async ({
  page,
}) => {
  await page.goto("/builder");
  const panel = page.getByRole("region", { name: "Inspector", exact: true });
  await panel.getByRole("button", { name: "Previous node" }).click();
  await panel.getByRole("combobox", { name: "Trigger type" }).click();
  await page.getByRole("option", { name: "Webhook Trigger" }).click();
  const shortcut = page.getByRole("button", { name: "Webhook settings" });
  await shortcut.click();
  await expect(
    panel.getByRole("tab", { name: "Settings", selected: true }),
  ).toBeVisible();
  await expect(
    panel.getByText("Save this draft to listen for a test event."),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Next node" }).click();
  await expect(
    panel.getByRole("tab", { name: "Parameters", selected: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 815, height: 573 });
  await shortcut.click();
  await expect(
    panel.getByRole("tab", { name: "Settings", selected: true }),
  ).toBeVisible();
  await expect(
    panel.getByText("Save this draft to listen for a test event."),
  ).toBeVisible();
});

test("inspector shows long Switch routes and named Join inputs in both directions", async ({
  page,
}) => {
  const route = "InternationalPriorityFulfillment";
  const destination = "InternationalFulfillmentReconciliation".repeat(2);
  await page.evaluate(
    ({ route, destination }) => {
      function node(
        id: string,
        kind: string,
        label: string,
        x: number,
        config: Record<string, string>,
      ) {
        return {
          id,
          type: "workflow",
          position: { x, y: 0 },
          data: { kind, label, config },
        };
      }
      const nodes = [
        node("start", "manual", "Start", 0, { json: "{}" }),
        node("route", "switch", "Route orders", 240, {
          mode: "first",
          valueMode: "fixed",
          value: "country",
          rules: JSON.stringify([
            {
              id: "case_export",
              label: route,
              color: "#ffffff",
              operator: "equals",
              value: "export",
            },
          ]),
        }),
        node("join", "join", destination, 480, {
          mode: "inner",
          leftKey: "id",
          rightKey: "id",
          collision: "error",
          limit: "1000",
        }),
      ];
      const edges = [
        {
          id: "start-route",
          source: "start",
          sourceHandle: "out",
          target: "route",
          targetHandle: "in",
        },
        {
          id: "export",
          source: "route",
          sourceHandle: "case_export",
          target: "join",
          targetHandle: "left",
        },
        {
          id: "other",
          source: "route",
          sourceHandle: "fallback",
          target: "join",
          targetHandle: "right",
        },
      ];
      localStorage.setItem(
        "workflow-builder:draft:v1",
        JSON.stringify({ name: "Routes", nodes, edges }),
      );
    },
    { route, destination },
  );
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/builder");
  await page.getByRole("button", { name: "Inspector", exact: true }).click();
  const panel = page.getByRole("region", { name: "Inspector", exact: true });
  await panel.getByRole("button", { name: "Next node" }).click();
  const links = panel.getByRole("tab", { name: "Links" });
  await links.click();
  const list = panel.getByRole("tabpanel", { name: "Links" });
  const branch = list.getByRole("button", {
    name: new RegExp(`${route} → Left`),
  });
  await expect(branch).toBeVisible();
  await expect(list.getByText("Fallback → Right")).toBeVisible();
  expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await branch.click();
  await expect(panel.getByLabel("Node name", { exact: true })).toHaveValue(
    destination,
  );
  await links.click();
  await expect(
    list.getByRole("button", { name: /Route orders Fallback → Right/ }),
  ).toBeVisible();
  await branch.click();
  await expect(panel.getByLabel("Node name", { exact: true })).toHaveValue(
    "Route orders",
  );
});

test("expanded node settings retain parameter edits across tabs", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Use template" }).first().click();
  await editTile(page, "cost", "Copy hours");
  const editor = page.getByRole("dialog", { name: "Node editor" });
  const field = editor.locator("#setting-field");
  await field.fill("estimatedHours");
  await editor.getByRole("tab", { name: "Settings", exact: true }).click();
  await expect(field).toBeHidden();
  await expect(editor.getByText("Node ID", { exact: true })).toBeVisible();
  await expect(editor.getByText("On failure", { exact: true })).toBeVisible();
  await editor.getByRole("tab", { name: "Parameters", exact: true }).click();
  await expect(field).toHaveValue("estimatedHours");
});

test("test without one transform leaves the authoring graph intact", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Use template" }).first().click();
  const rate = await settledTile(page, "rate");
  await rate.hover();
  await rate
    .getByRole("button", {
      name: "Test without Apply hourly rate",
      exact: true,
    })
    .click();
  await expect(
    rate.getByText("Bypassed in test", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
  await expect(
    page.locator(
      '.react-flow__node[data-id="quote"] [data-status="succeeded"]',
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Test workflow", exact: true })
    .click();
  await expect(rate.locator('[data-status="succeeded"]')).toBeVisible();
  await expect(rate.getByText("Bypassed in test", { exact: true })).toHaveCount(
    0,
  );
});

test("find and reset a parameter, navigate nodes and remember widths", async ({
  page,
}) => {
  await page.goto("/builder");
  await page.getByRole("button", { name: "Expand node editor" }).click();
  const editor = page.getByRole("dialog", { name: "Node editor" });
  const input = editor.locator("#setting-field");
  await input.fill("invoice");
  await editor.getByRole("tab", { name: "Settings", exact: true }).click();
  await editor.getByRole("button", { name: "Find parameter" }).click();
  await page.getByPlaceholder("Find parameter…").fill("Field");
  await page.keyboard.press("Enter");
  await expect(input).toBeFocused();
  await editor
    .getByRole("button", { name: "Reset Field", exact: true })
    .click();
  await expect(input).not.toHaveValue("invoice");
  await editor.getByRole("button", { name: "Next node", exact: true }).click();
  await expect(editor.getByLabel("Node name", { exact: true })).toHaveValue(
    "Priority order",
  );
  await editor
    .getByRole("button", { name: "Previous node", exact: true })
    .click();
  await expect(editor.getByRole("separator").locator("svg")).toHaveCount(0);
  const handle = editor.getByRole("separator").first();
  const measure = () => handle.evaluate((el) => el.getBoundingClientRect().x);
  const start = await measure();
  await handle.hover();
  await page.mouse.down();
  await page.mouse.move(start + 70, 300, { steps: 8 });
  await page.mouse.up();
  await expect.poll(measure).toBeGreaterThan(start + 40);
  const width = await measure();
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Expand node editor" }).click();
  await expect
    .poll(async () => Math.abs((await measure()) - width))
    .toBeLessThan(5);
});

test("keyboard connection picker creates a node, inspects and disconnects its edge", async ({
  page,
}) => {
  await page.goto("/builder");
  const port = page.locator(
    '.react-flow__node[data-id="priority"] .react-flow__handle-right',
  );
  await port.focus();
  await page.keyboard.press("Enter");
  await page.getByPlaceholder("Search nodes and ports…").fill("Math");
  await page.keyboard.press("Enter");
  await expect(page.locator(".react-flow__edge")).toHaveCount(4);
  const edge = page.locator(
    '.react-flow__edge:has([data-drop-edge^="priority:"])',
  );
  await edge.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Inspect connection" }).click();
  await expect(
    page.getByRole("dialog", { name: "Connection data" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Disconnect selection" }).click();
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".react-flow__edge")).toHaveCount(4);
});

test("quick add, replacement and undo preserve a connected branch", async ({
  page,
}) => {
  await page.goto("/builder");
  const priority = await settledTile(page, "priority");
  await priority.hover();
  await priority
    .getByRole("button", { name: /Add after Priority order/ })
    .click();
  await page.getByPlaceholder("Search nodes and ports…").fill("Output");
  await page.getByRole("option", { name: "Output", exact: true }).click();
  await expect(page.locator(".react-flow__edge")).toHaveCount(4);
  await priority.hover();
  await priority
    .getByRole("button", { name: "Replace Priority order" })
    .click();
  const replace = page.getByRole("dialog", { name: "Replace Priority order" });
  await replace.getByPlaceholder("Find a replacement…").fill("Math");
  await replace.getByRole("option", { name: "Math", exact: true }).click();
  await expect(
    replace.getByText("All connections will be kept."),
  ).toBeVisible();
  await replace
    .getByRole("button", { name: "Replace node", exact: true })
    .click();
  await expect(priority.locator("svg[data-kind=math]")).toBeVisible();
  await expect(page.locator(".react-flow__edge")).toHaveCount(4);
  await page.keyboard.press("Control+z");
  await expect(priority.locator("svg[data-kind=set]")).toBeVisible();
});
test("nested groups resize, save and reload with a persistent compact canvas", async ({
  page,
}) => {
  await page.goto("/builder");
  const node = (id: string) =>
    page.locator(`.react-flow__node[data-id="${id}"]`);
  await node("priority").click();
  await node("standard").click({ modifiers: ["Control"] });
  const group = page.getByRole("button", {
    name: "Group selected nodes",
    exact: true,
  });
  await group.click();
  await page.keyboard.press("Control+a");
  await group.click();
  const groups = page.locator('[aria-label="Node group"]');
  await expect(groups).toHaveCount(2);
  const width = () => groups.first().evaluate((el) => el.clientWidth);
  const initial = await width();
  await groups
    .first()
    .getByRole("button", { name: "Resize group" })
    .press("ArrowRight");
  await expect.poll(width).toBe(initial + 16);
  await page.getByRole("button", { name: "Navigate canvas" }).click();
  await page.getByRole("tab", { name: "View", exact: true }).click();
  await page.getByRole("switch", { name: "Compact canvas" }).click();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Save workflow", exact: true })
    .click();
  await expect(page).toHaveURL(/workflow=/);
  await page.reload();
  await expect(groups).toHaveCount(2);
  await expect.poll(width).toBe(initial + 16);
  await page.getByRole("button", { name: "Navigate canvas" }).click();
  await page.getByRole("tab", { name: "View", exact: true }).click();
  await expect(
    page.getByRole("switch", { name: "Compact canvas" }),
  ).toBeChecked();
});

test("map sample fields with nested destinations and reopen the saved plan", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Use template" }).first().click();
  await editTile(page, "cost", "Copy hours");
  const editor = page.getByRole("dialog", { name: "Node editor" });
  await editor.getByRole("button", { name: "Build mapping" }).click();
  const mapper = page.getByRole("dialog", { name: "Map fields" });
  await mapper
    .getByRole("button", { name: "Map $json.hours", exact: true })
    .click();
  await mapper.getByLabel("Destination 1").fill("invoice.hours");
  await expect(mapper.getByLabel("Mapped output")).toContainText('"hours": 16');
  await mapper.getByRole("button", { name: "Apply mapping" }).click();
  await editor.getByRole("button", { name: "Edit mapping" }).click();
  await expect(mapper.getByLabel("Destination 1")).toHaveValue("invoice.hours");
  await mapper
    .getByRole("button", { name: "Map $json.hours", exact: true })
    .click();
  await mapper.getByLabel("Destination 2").fill("invoice");
  await expect(
    mapper.getByRole("button", { name: "Apply mapping" }),
  ).toBeDisabled();
  await mapper.getByRole("button", { name: "Cancel" }).click();
  await editor.getByRole("button", { name: "Edit mapping" }).click();
  await expect(mapper.getByLabel("Destination 2")).toHaveCount(0);
});

test("format, debug and compare expression defaults before applying with the keyboard", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Use template" }).first().click();
  await editTile(page, "cost", "Copy hours");
  const editor = page.getByRole("dialog", { name: "Node editor" });
  await editor.getByRole("button", { name: "Expand editor" }).click();
  const studio = page.getByRole("dialog", { name: "Edit expression" });
  const code = studio.locator(".cm-content");
  await code.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("{{ bad }}");
  await expect(
    studio.getByRole("button", { name: "Apply expression" }),
  ).toBeDisabled();
  await studio.getByRole("button", { name: /Go to error/ }).click();
  await page.keyboard.insertText("{{$json.hours ?? 3}}");
  await studio.getByRole("button", { name: "Format", exact: true }).click();
  await expect(code).toHaveText("{{ $json.hours ?? 3 }}");
  await studio.getByText("Compare sample inputs", { exact: true }).click();
  await studio.getByLabel("Sample inputs").fill('[{},{"hours":0}]');
  await expect(studio.getByText("number · 3", { exact: true })).toBeVisible();
  await expect(studio.getByText("number · 0", { exact: true })).toBeVisible();
  await studio.getByRole("tab", { name: "Functions" }).click();
  await studio.getByLabel("Search snippets").fill("uppercase");
  await studio.getByRole("button", { name: "Favorite upper" }).click();
  await expect(
    studio.getByRole("button", { name: "Favorite upper" }),
  ).toHaveAttribute("aria-pressed", "true");
  await code.click();
  await page.keyboard.press("Control+Enter");
  await expect(editor.locator("#setting-value")).toHaveValue(
    "{{ $json.hours ?? 3 }}",
  );
});
test("publish and execute a mapped value on the worker", async ({ page }) => {
  await page.goto("/builder");
  await editTile(page, "priority", "Priority order");
  const editor = page.getByRole("dialog", { name: "Node editor" });
  await editor.getByRole("button", { name: "Build mapping" }).click();
  const mapper = page.getByRole("dialog", { name: "Map fields" });
  await mapper
    .getByRole("button", { name: "Map $json.total", exact: true })
    .click();
  await mapper.getByLabel("Destination 1").fill("summary.amount");
  await mapper.getByRole("button", { name: "Apply mapping" }).click();
  await expect(mapper).toHaveCount(0);
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByRole("button", { name: "Save workflow", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Publish workflow", exact: true }),
  ).toBeEnabled();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await button("Run workflow").click();
  await expect(page.getByText(/"amount": 240/).first()).toBeVisible();
});

test("expanded editor tests a path and exposes searchable output formats", async ({
  page,
}) => {
  await page.goto("/builder");
  await editTile(page, "check", "Check total");
  const editor = page.getByRole("dialog", { name: "Node editor" });
  await editor.getByRole("button", { name: "Test through node" }).click();
  const output = editor.getByRole("region", { name: "Output", exact: true });
  await expect(output.getByText(/Path test · succeeded/)).toBeVisible();
  await output.getByRole("tab", { name: "Table", exact: true }).click();
  await expect(output.getByRole("table")).toBeVisible();
  await output.getByRole("tab", { name: "JSON", exact: true }).click();
  await output.getByRole("searchbox").fill("total");
  await expect(
    output.getByRole("tab", { name: "Fields", selected: true }),
  ).toBeVisible();
});

test("timeline scrubs a preview and restores the canvas on exit", async ({
  page,
}) => {
  await page.goto("/builder");
  await settledTile(page, "check");
  await page
    .getByRole("button", { name: "Test workflow", exact: true })
    .click();
  await page.getByRole("tab", { name: "Timeline", exact: true }).click();
  const slider = page.getByRole("slider", { name: "Replay step" });
  await slider.press("Home");
  await expect(page.locator('[data-replay="true"]')).toHaveCount(1);
  await expect(
    page.locator('.react-flow__node [data-status="succeeded"]'),
  ).toHaveCount(1);
  await page.getByRole("tab", { name: "Output", exact: true }).click();
  await expect(page.locator('[data-replay="true"]')).toHaveCount(0);
  await expect(
    page.locator('.react-flow__node [data-status="succeeded"]'),
  ).toHaveCount(3);
});

test("library grid renders the saved topology and remembers the layout", async ({
  page,
}) => {
  await page.goto("/builder?workflow=order-starter");
  await page
    .getByRole("button", { name: "Save workflow", exact: true })
    .click();
  await page.waitForURL(/workflow=[0-9a-f-]{36}/);
  const id = new URL(page.url()).searchParams.get("workflow");
  await page.goto("/");
  await page.getByRole("button", { name: "Grid view" }).click();
  const card = page
    .locator("li")
    .filter({ has: page.locator(`a[href="/builder?workflow=${id}"]`) })
    .last();
  await expect(card.locator("svg[data-kind]")).toHaveCount(18);
  await expect(card.getByText("17 nodes · 21 connections")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Grid view" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await card.getByRole("button", { name: /^Favorite / }).click();
  await expect(
    card.getByRole("button", { name: /^Favorite / }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(card).toBeVisible();
  await page.getByRole("button", { name: "List view" }).click();
  await expect(card.getByText("17 nodes · 21 connections")).toHaveCount(0);
  const sidebar = await page
    .getByRole("navigation", { name: "Workspace", exact: true })
    .elementHandle();
  await card.getByRole("button", { name: /^Manage Order fulfillment/ }).click();
  await expect(
    page.getByRole("menuitem", { name: "Version history" }),
  ).toHaveAttribute("href", `/versions?workflow=${id}`);
  await page.getByRole("menuitem", { name: "Version history" }).click();
  await expect(page.getByRole("banner")).toContainText("Version history");
  await expect(
    page
      .getByRole("navigation", { name: "Workspace", exact: true })
      .getByRole("link", { name: "Workflows", exact: true }),
  ).toHaveAttribute("aria-current", "location");
  expect(await sidebar.evaluate((node) => node.isConnected)).toBe(true);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(page.getByRole("button", { name: "List view" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Toggle filters" }).click();
  await page.getByLabel("Workflow status").click();
  await page.getByRole("option", { name: "Published" }).click();
  await expect(card).toHaveCount(0);
  await page.getByLabel("Workflow status").click();
  await page.getByRole("option", { name: "Draft" }).click();
  await expect(card).toBeVisible();
});

test("motion gallery honors reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/design-system");
  const tokens = page.getByRole("region", { name: "Design tokens" });
  await tokens.getByRole("button", { name: "Motion", exact: true }).click();
  await tokens.getByRole("button", { name: "Preview motion" }).click();
  await expect(tokens.getByText("Reduced motion enabled")).toBeVisible();
});

test.describe("touch authoring", () => {
  test.use({ hasTouch: true, viewport: { width: 815, height: 573 } });
  test("draft debugger stays reachable on a narrow screen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/builder");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("Debug workflow").tap();
    await page.getByRole("checkbox", { name: /Check total/ }).check();
    await button("Apply breakpoints").tap();
    await button("Open workflows").tap();
    await page
      .getByRole("menuitem", { name: "Debug workflow with breakpoints" })
      .tap();
    await expect(
      page.getByRole("checkbox", { name: /Check total/ }),
    ).toBeChecked();
  });
  test("compact editor links tab panels and preserves parameter edits", async ({
    page,
  }) => {
    await page.goto("/builder");
    const tile = await settledTile(page, "check");
    await tile.locator("svg[data-kind]").tap();
    const editor = page.getByRole("dialog", { name: "Node editor" });
    const tabs = editor.getByRole("tablist", { name: "Node editor views" });
    await editor.locator("#setting-field").fill("amount");
    await tabs.getByRole("tab", { name: "Input" }).tap();
    await expect(
      editor.getByRole("tabpanel", { name: "Input", exact: true }),
    ).toBeVisible();
    await tabs.getByRole("tab", { name: "Input" }).press("ArrowRight");
    await expect(
      editor.getByRole("tabpanel", { name: "Node", exact: true }),
    ).toBeVisible();
    await expect(editor.locator("#setting-field")).toHaveValue("amount");
    await page.setViewportSize({ width: 390, height: 720 });
    await expect(editor.getByRole("button", { name: "Done" })).toBeInViewport();
    expect(
      await editor.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  });
  test("40-node draft stays navigable by touch and keyboard after auto-layout", async ({
    page,
  }) => {
    await page.evaluate(() => {
      const nodes = Array.from({ length: 40 }, (_, i) => ({
        id: `n${i}`,
        type: "workflow",
        position: { x: (i % 8) * 260, y: Math.floor(i / 8) * 180 },
        data: {
          kind: i ? "set" : "manual",
          label: `Stage ${i + 1}`,
          config: i
            ? { field: "value", value: "example", valueMode: "fixed" }
            : { json: "{}" },
        },
      }));
      const edges = nodes.slice(1).map(({ id }, i) => ({
        id: `n${i}:out:${id}`,
        source: `n${i}`,
        target: id,
        sourceHandle: "out",
        targetHandle: "in",
      }));
      localStorage.setItem(
        "workflow-builder:draft:v1",
        JSON.stringify({ name: "Long workflow", nodes, edges }),
      );
    });
    await page.goto("/builder");
    const nav = page.getByRole("button", { name: "Navigate canvas" });
    await expect(nav).toContainText("40 nodes");
    await page.getByRole("button", { name: "Auto-layout", exact: true }).tap();
    await expect(
      page.getByRole("button", { name: "Undo", exact: true }),
    ).toBeEnabled();
    await nav.tap();
    const find = page.getByRole("combobox", { name: "Find node" });
    await find.fill("Stage 40");
    await find.press("Enter");
    const last = page.locator('.react-flow__node[data-id="n39"]');
    await expect(last).toBeInViewport();
    await expect
      .poll(() => page.locator(".react-flow__node").count())
      .toBeLessThan(40);
    await last.locator("svg[data-kind]").tap();
    await expect(page.getByLabel("Node name", { exact: true })).toHaveValue(
      "Stage 40",
    );
  });
});

test("mapping navigates array samples and supports keyboard and drag placement", async ({
  page,
}) => {
  await page.goto("/builder");
  await editTile(page, "priority", "Priority order");
  const editor = page.getByRole("dialog", { name: "Node editor" });
  await editor.getByText("Edit sample JSON", { exact: true }).first().click();
  const orders = Array.from({ length: 26 }, (_, i) =>
    i === 25 ? { last: 1 } : { price: i === 0 ? "free" : i, sku: "Item" },
  );
  await editor
    .getByLabel("Sample input JSON")
    .first()
    .fill(JSON.stringify({ orders }));
  await editor.getByRole("button", { name: "Build mapping" }).click();
  const mapping = page.getByRole("dialog", { name: "Map fields" });
  await mapping.getByLabel("Mapping mode").click();
  await page.getByRole("option", { name: "Map each item" }).click();
  await expect(
    mapping.getByRole("button", { name: "Map $json.price", exact: true }),
  ).toContainText("string / number");
  await mapping
    .getByRole("button", { name: "Map $json.sku", exact: true })
    .press("Enter");
  await expect(mapping.getByLabel("Source 1")).toHaveValue("$json.sku");
  await mapping.getByRole("button", { name: "Next items" }).click();
  await mapping
    .getByRole("button", { name: "Map $json.last", exact: true })
    .dragTo(mapping.getByRole("button", { name: "Add row" }));
  await expect(mapping.getByLabel("Source 2")).toHaveValue("$json.last");
});

test("the sidebar and header stay mounted while workspace data loads", async ({
  page,
}) => {
  const nav = page.getByRole("navigation", { name: "Workspace", exact: true });
  const sidebar = await nav.elementHandle();
  const header = await page.getByRole("banner").elementHandle();
  const toggle = page.getByRole("button", { name: "Toggle sidebar" });
  // Hold the data request so this also covers navigation on a slow connection.
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/analytics", async (route) => {
    if (route.request().method() === "POST") await hold;
    await route.continue();
  });
  try {
    const link = nav.getByRole("link", { name: "Analytics" });
    await link.click();
    await expect(
      page.getByRole("main").getByText("Loading analytics…"),
    ).toBeVisible();
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("banner")).toContainText("Analytics");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(await sidebar.evaluate((node) => node.isConnected)).toBe(true);
    expect(await header.evaluate((node) => node.isConnected)).toBe(true);
  } finally {
    release();
  }
  await expect(page.getByText("Loading analytics…")).toBeHidden();
  await page.keyboard.press("Control+k");
  const input = page.getByPlaceholder("Find actions or workflows…");
  await input.fill("Settings");
  await input.press("Enter");
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(await sidebar.evaluate((node) => node.isConnected)).toBe(true);
  expect(await header.evaluate((node) => node.isConnected)).toBe(true);
});

test("workspace navigation persists across pages and fits narrow screens", async ({
  page,
}) => {
  const toggle = page.getByRole("button", { name: "Toggle sidebar" });
  await toggle.click();
  const nav = page.getByRole("navigation", { name: "Workspace", exact: true });
  await nav.getByRole("link", { name: "Workflows", exact: true }).click();
  await expect(page).toHaveTitle("Workflows · Workflow Engine");
  await expect(
    nav.getByRole("link", { name: "Workflow Engine" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Toggle color theme" }),
  ).toHaveCount(1);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await page.setViewportSize({ width: 360, height: 780 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Design system" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Design system", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  for (const title of [
    "Templates",
    "Dependencies",
    "Analytics",
    "Credentials",
    "Notifications",
    "Executions",
    "Settings",
  ]) {
    await page.goto(`/${title.toLowerCase()}`);
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("main").getByRole("heading", { level: 1 }),
    ).toHaveText(new RegExp(title, "i"));
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      title,
    ).toBeLessThanOrEqual(360);
  }
});

async function runTemplate(page: Page) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await button("Use template").first().click();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await button("Run workflow").click();
  await tab("History").click();
  await expect(
    page
      .getByRole("navigation", { name: "Workflow runs" })
      .getByRole("button", { name: /succeeded/i })
      .first(),
  ).toBeVisible();
}

test("execution center filters, sorts and inspects a worker timeline", async ({
  page,
}) => {
  await runTemplate(page);
  // Other specs can leave successful webhook deliveries in the shared workspace.
  await page.waitForURL(/workflow=[0-9a-f-]{36}/);
  const workflowId = new URL(page.url()).searchParams.get("workflow");
  const executions = `/executions?workflowId=${workflowId}`;
  await page.goto(executions);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const table = page.getByRole("table", { name: "Workflow executions" });
  await expect(table).toContainText(/succeeded/i);
  await expect(
    table
      .getByRole("row")
      .filter({ hasText: /succeeded/i })
      .first()
      .getByRole("checkbox"),
  ).toHaveCount(0);
  await page.getByRole("combobox", { name: "Execution status" }).click();
  await page.getByRole("option", { name: /^succeeded$/i }).click();
  await expect(table).toContainText(/succeeded/i);
  await expect(table.getByRole("checkbox")).toHaveCount(0);
  await button("Pause updates").click();
  await expect(button("Resume updates")).toBeVisible();
  await page.getByRole("combobox", { name: "Trigger type" }).click();
  await page.getByRole("option", { name: "Webhook" }).click();
  await expect(page.getByText("No matching executions")).toBeVisible();
  await button("Clear filters").first().click();
  await expect(table).toBeVisible();
  await page.goto(executions);
  await table.getByRole("button", { name: "Duration" }).click();
  await expect(
    table.getByRole("columnheader", { name: "Duration" }),
  ).toHaveAttribute("aria-sort", "descending");
  await table
    .getByRole("button", { name: /Inspect run/ })
    .first()
    .click();
  const drawer = page.getByRole("dialog");
  await expect(
    drawer.getByRole("button", { name: "Rerun", exact: true }),
  ).toBeVisible();
  const formats = drawer.getByRole("tablist", { name: /format$/ }).first();
  await expect(formats).toHaveCSS("scrollbar-width", "none");
  await expect(formats).toHaveAttribute("data-variant", "line");
  expect(
    await formats.evaluate((el) => el.scrollHeight <= el.clientHeight),
  ).toBe(true);

  await formats.getByRole("tab", { name: "Fields" }).click();
  await expect(formats.getByRole("tab", { name: "Fields" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await drawer.getByRole("tab", { name: "Replay" }).click();
  await expect(
    drawer.getByRole("button", { name: "Focus step" }),
  ).toBeVisible();
  await expect(drawer.locator(".react-flow__attribution")).toHaveCount(0);
  await drawer.getByRole("tab", { name: "Details" }).click();
  await expect(formats.getByRole("tab", { name: "Fields" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const resize = drawer.getByRole("separator", {
    name: "Resize execution details",
  });
  await resize.press("ArrowRight");
  await expect(resize).toHaveAttribute("aria-valuenow", "688");
  await page.setViewportSize({ width: 360, height: 760 });
  const input = drawer.getByRole("heading", { name: "Input", exact: true });
  const output = drawer.getByRole("heading", { name: "Output", exact: true });
  await expect(output).toBeVisible();
  expect(
    await output.evaluate((el) => el.getBoundingClientRect().top),
  ).toBeGreaterThan(
    await input.evaluate((el) => el.getBoundingClientRect().bottom),
  );
  expect(await drawer.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await drawer.getByRole("tab", { name: "Timeline" }).click();
  await expect(
    drawer.getByRole("region", { name: "Node timeline" }),
  ).toContainText("attempts");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await page.setViewportSize({ width: 360, height: 760 });
  await expect(
    page.getByRole("combobox", { name: "Sort executions by" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("analytics charts a worker run and keeps the selected view across UTC ranges", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await runTemplate(page);
  await page.goto("/analytics");
  const activity = page.getByRole("region", { name: "Run activity" });
  await expect(activity.locator("svg.recharts-surface").first()).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Run outcomes" }),
  ).toContainText("Succeeded");
  await expect(
    page.getByRole("table", { name: "Slowest node types" }),
  ).toContainText("Manual trigger");
  const tables = ["Most executed workflows", "Slowest node types"].map((name) =>
    page.getByRole("table", { name, exact: true }),
  );
  for (const table of tables) {
    await expect(table.locator("..")).toHaveCSS("overflow-y", "auto");
    await expect(table.locator("thead")).toHaveCSS("position", "sticky");
  }
  const heights = await Promise.all(
    tables.map((table) =>
      table.evaluate((el) => el.closest("section")?.clientHeight),
    ),
  );
  expect(heights[0]).toBe(heights[1]);
  await expect(activity.getByRole("tablist")).toHaveAttribute(
    "data-variant",
    "line",
  );
  await tab("Duration").click();
  await expect(activity.getByText("Peak daily average")).toBeVisible();
  await button("Choose date range").click();
  await button("Last 30 days").click();
  await expect(tab("Duration")).toHaveAttribute("aria-selected", "true");
  await tab("Table").click();
  const table = page.getByRole("table", { name: "Daily run data in UTC" });
  await expect(table.locator("tbody tr")).toHaveCount(30);
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(table).toBeVisible();
  expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await button("Choose date range").click();
  await page.getByLabel("From", { exact: true }).fill("2001-01-01");
  await expect(button("Apply range")).toBeDisabled();
  await page.getByLabel("Through", { exact: true }).fill("2001-01-01");
  await button("Apply range").click();
  await expect(page.getByText("No runs in this date range")).toBeVisible();
  await button("Choose date range").click();
  await button("Last 7 days").click();
  await expect(table.locator("tbody tr")).toHaveCount(7);
});

test("analytics drill-downs preserve UTC days and show only matching executions", async ({
  page,
}) => {
  await runTemplate(page);
  await page.goto("/analytics");
  const sidebar = await page
    .getByRole("navigation", { name: "Workspace", exact: true })
    .elementHandle();
  const compare = page.getByRole("button", { name: "Compare previous period" });
  const activity = page.getByRole("region", { name: "Run activity" });
  const runs = page.getByRole("table", { name: "Workflow executions" });
  const period = page.getByRole("region", { name: "Period comparison" });
  const status = page.getByRole("combobox", { name: "Execution status" });
  await compare.click();
  await expect(period).toContainText("Previous period");
  const chart = activity.locator(".recharts-bar-rectangle path").first();
  await expect(chart).toBeVisible();
  await chart.click();
  await expect(status).toContainText("Succeeded");
  await expect(runs).toContainText(/succeeded/i);
  const params = new URL(page.url()).searchParams;
  expect(params.get("start")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(params.get("end")).toBe(params.get("start"));
  await expect(
    page.getByRole("button", { name: "Choose date range" }),
  ).toContainText("UTC");
  await page.goBack();
  await expect(compare).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("tab", { name: "Duration", exact: true }).click();
  await activity
    .getByRole("link", { name: /Finished runs on/ })
    .first()
    .click();
  await expect(status).toContainText("All finished");
  expect(await sidebar.evaluate((node) => node.isConnected)).toBe(true);
  await expect(runs).toContainText(/succeeded/i);
  await page.goBack();
  await expect(
    page.getByRole("tab", { name: "Duration", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page.getByRole("link", { name: "Inspect succeeded runs" }).click();
  await expect(status).toContainText("Succeeded");
  await page.getByRole("button", { name: "Clear filters" }).first().click();
  await expect(status).toContainText("All statuses");
  await expect(page.getByLabel("Local execution date")).toBeVisible();
  await page.goBack();
  await page.setViewportSize({ width: 360, height: 760 });
  await expect(period).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("link", { name: /View \d+ runs of/ })
    .first()
    .click();
  await expect(runs).toContainText(/succeeded/i);
  expect(new URL(page.url()).searchParams.get("workflowId")).toBeTruthy();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("workspace motion keeps keyboard disclosures and selection aligned after interruptions", async ({
  page,
}) => {
  const details = page.locator("article details").first();
  const summary = details.locator("summary");
  await summary.press("Enter");
  await expect(details.locator("ol")).toBeVisible();
  await summary.press("Space");
  await summary.press("Enter");
  await expect(summary).toBeFocused();
  await expect(details.locator("ol")).toBeVisible();
  await expect(details.locator("ol").locator("..")).toHaveCSS("opacity", "1");
  const nav = page.getByRole("navigation", { name: "Workspace", exact: true });
  const sidebar = await nav.elementHandle();
  for (const label of ["Workflows", "Settings", "Workflows"]) {
    const link = nav.getByRole("link", { name: label, exact: true });
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
  }
  const selected = nav.locator("a[aria-current]");
  await expect(selected).toHaveCount(1);
  await expect
    .poll(() =>
      selected.evaluate((el) => {
        const row = el.getBoundingClientRect();
        const highlight = el
          .querySelector("span[aria-hidden]")
          ?.getBoundingClientRect();
        return (
          !!highlight &&
          Math.abs(row.top - highlight.top) < 1 &&
          Math.abs(row.width - highlight.width) < 1
        );
      }),
    )
    .toBe(true);
  expect(await sidebar.evaluate((el) => el.isConnected)).toBe(true);
  await expect(page.getByRole("main")).toHaveCSS("opacity", "1");
  await expect(page.getByRole("main")).toHaveCSS("transform", "none");
});

test("reduced motion keeps route and disclosure content stationary", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.waitForLoadState("networkidle");
  const main = page.getByRole("main");
  const summary = main.locator("article summary").first();
  await summary.press("Enter");
  await expect(main.locator("article details[open] ol")).toBeVisible();
  await expect(summary.locator("+ div")).toHaveCSS("transform", "none");
  await page
    .getByRole("navigation", { name: "Workspace", exact: true })
    .getByRole("link", { name: "Settings", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Workspace settings" }),
  ).toBeVisible();
  expect(
    await main.evaluate((el) => [
      el.style.opacity,
      el.style.transform,
      el.getAnimations().length,
    ]),
  ).toEqual(["", "", 0]);
});

test("execution views restore search, columns and direct run links", async ({
  page,
}) => {
  await runTemplate(page);
  await page.goto("/executions");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.getByLabel("Search executions").fill("Project cost");
  await expect(page).toHaveURL(/search=Project\+cost/);
  await button("Visible columns").click();
  await page.getByRole("checkbox", { name: "Trigger", exact: true }).uncheck();
  await page.keyboard.press("Escape");
  await button("Views").click();
  await page.getByLabel("View name").fill("Costs");
  await button("Save").click();
  await button("Clear filters").first().click();
  await page.reload();
  await button("Views").click();
  await button("Costs").click();
  await expect(page.getByLabel("Search executions")).toHaveValue(
    "Project cost",
  );
  await expect(page.getByRole("columnheader", { name: "Trigger" })).toHaveCount(
    0,
  );
  await page
    .getByRole("button", { name: /Inspect run/ })
    .first()
    .click();
  await expect(page).toHaveURL(/run=/);
  const details = page.getByRole("dialog");
  await expect(details).toBeVisible();
  await details.getByRole("button", { name: "Close", exact: true }).click();
  await expect(details).toBeHidden();
  const inspect = page.getByRole("button", { name: /Inspect run/ }).first();
  await expect(inspect).toBeFocused();
  await inspect.click();
  await expect(page).toHaveURL(/run=/);
  await page.reload();
  await expect(button("Copy run link")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Timeline" })).toBeVisible();
});
test("node performance opens executions with matching attempts", async ({
  page,
}) => {
  await runTemplate(page);
  await page.goto("/analytics");
  const panel = page.getByRole("region", { name: "Node performance" });
  await expect(panel).toContainText("P99");
  const rankings = page.getByRole("region", { name: "Node rankings" });
  await expect(rankings).toBeVisible();

  expect(await rankings.evaluate((el) => el.clientHeight)).toBe(
    await panel.evaluate((el) => el.clientHeight),
  );
  await panel.getByRole("combobox", { name: "Node type" }).click();
  await page.getByRole("option", { name: "Manual trigger" }).click();
  await panel
    .getByRole("link", { name: /Runs on/ })
    .first()
    .click();
  await expect(page).toHaveURL(/nodeKind=manual/);
  await expect(
    page.getByRole("table", { name: "Workflow executions" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Remove node filter" }).click();
  await expect(page).not.toHaveURL(/nodeKind=/);
});

test("credential drawers create, filter, rotate and revoke without exposing secrets", async ({
  page,
}) => {
  await page.goto("/credentials");
  const name = "Inventory test";
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const secret = crypto.randomUUID();
  await button("Add credential").click();
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await dialog.locator("input[name=secret]").fill(secret);
  await dialog.getByRole("button", { name: "Add credential" }).click();
  await expect(dialog).toBeHidden();
  const card = page.getByRole("listitem").filter({ hasText: name }).first();
  await expect(card).toContainText("Revision 1");
  await page.getByLabel("Search credentials").fill(name);
  await card.getByRole("button", { name: "Test connection" }).click();
  await expect(dialog).toContainText("No GET endpoint approved");
  await page.keyboard.press("Escape");
  await card.getByRole("button", { name: "Replace secret" }).click();
  await expect(dialog.locator("input[name=secret]")).toHaveValue("");
  await dialog.locator("input[name=secret]").fill(crypto.randomUUID());
  await dialog.getByRole("button", { name: "Replace secret" }).click();
  await expect(card).toContainText("Revision 2");
  await button(`Revoke ${name}`).click();
  await expect(dialog).toContainText("No workflow versions reference");
  await dialog.getByRole("button", { name: "Revoke credential" }).click();
  await expect(card).toContainText("Revoked");
  expect(
    await page.evaluate(
      (s) =>
        document.body.innerHTML.includes(s) ||
        JSON.stringify(localStorage).includes(s),
      secret,
    ),
  ).toBe(false);
});

test("bulk actions confirm selected runs and retain the original failed attempts", async ({
  page,
  request,
}) => {
  const api = "http://127.0.0.1:26301/playground";
  for (const retry of [false, true]) {
    const operation = retry
      ? {
          kind: "math",
          config: { field: "missing", operator: "add", value: "10" },
        }
      : {
          kind: "wait",
          config: { mode: "duration", unit: "hours", amount: "1", until: "" },
        };
    const saved = await request.post(`${api}/workflows`, {
      data: {
        name: retry ? "Batch retry" : "Batch cancel",
        nodes: [
          {
            id: "start",
            label: "Start",
            kind: "manual",
            config: { json: "{}" },
            x: 0,
            y: 0,
          },
          { id: "step", label: "Step", x: 200, y: 0, ...operation },
        ],
        edges: [{ source: "start", target: "step", sourcePort: "out" }],
      },
    });
    expect(saved.ok()).toBeTruthy();
    const { id, revision, versionId } = await saved.json();
    expect(
      (
        await request.post(`${api}/workflows/${id}/publish`, {
          data: { revision },
        })
      ).ok(),
    ).toBeTruthy();
    for (let i = 0; i < 2; i++)
      expect(
        (await request.post(`${api}/versions/${versionId}/runs`)).ok(),
      ).toBeTruthy();
    const runs = async () =>
      (await (await request.get(`${api}/runs?workflowId=${id}`)).json())
        .runs as { status: string; retryOf: string | null }[];
    await expect
      .poll(
        async () =>
          (await runs()).filter(
            (r) => r.status === (retry ? "failed" : "waiting"),
          ).length,
      )
      .toBe(2);
    await page.goto(`/executions?workflowId=${id}`);
    const selectAll = page.getByLabel("Select active and failed runs");
    await page
      .getByRole("checkbox", { name: /^Select run / })
      .first()
      .check();
    await expect(selectAll).toBeChecked({ indeterminate: true });
    await selectAll.check();
    await expect(selectAll).toBeChecked();
    await page
      .getByRole("button", {
        name: retry ? "Retry failed (2)" : "Cancel active (2)",
      })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(await runs()).toHaveLength(2);
    await dialog
      .getByRole("button", { name: retry ? "Confirm retry" : "Confirm cancel" })
      .click();
    await expect(dialog).toBeHidden();
    await expect
      .poll(
        async () =>
          (await runs()).filter((r) =>
            retry ? !!r.retryOf : r.status === "cancelled",
          ).length,
      )
      .toBe(2);
  }
});
test("template collections persist and preview installs a named draft", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Favorite Project cost" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByRole("link", { name: "Preview and use" }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await page.getByRole("button", { name: "Configure draft" }).click();
  await page.getByLabel("Draft name").fill("Retainer estimate");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page).toHaveURL(/builder\?workflow=/);
  await page.goto("/templates");
  await page.getByRole("button", { name: "Recently used" }).click();
  await expect(
    page.getByRole("heading", { name: "Project cost" }),
  ).toBeVisible();
});
test("library moves workflows into nested folders, saves a view and restores an archive", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.getByRole("link", { name: "Preview and use" }).first().click();
  await button("Configure draft").click();
  await page.getByLabel("Draft name").fill("Archive fixture");
  await button("Create draft").click();
  await expect(page).toHaveURL(/builder\?workflow=/);
  await page.goto("/");
  await button("Organize library").click();
  const organizer = page.getByRole("region", { name: "Organize library" });
  await expect(organizer.locator('[data-slot="collection-line"]')).toHaveCount(
    1,
  );
  const row = page.getByRole("checkbox", { name: "Select Archive fixture" });
  await row.check();
  await page.getByLabel("Destination folder").fill("Finance/Proposals");
  await button("Move selected").click();
  await button("Proposals").click();
  await button("Views").click();
  await page.getByLabel("View name").fill("My proposals");
  await button("Save view").click();
  await expect(button("My proposals")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("navigation", { name: "Folder breadcrumb" }),
  ).toContainText("Proposals");
  await button("Organize library").click();
  await row.check();
  page.once("dialog", (d) => d.accept());
  await button("Archive selected").click();
  await expect(row).toHaveCount(0);
  await button("Archived").click();
  await button("Restore").first().click();
  await expect(row).toBeVisible();
});
test("scoped search opens a node across workflows and remembers selected metadata", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/builder\?workflow=/);
  await page.goto("/templates");
  await page.keyboard.press("Control+k");
  const input = page.getByPlaceholder("Find actions or workflows…");
  await input.fill("template: prjct");
  await expect(
    page.getByRole("option", { name: /Project cost/ }).first(),
  ).toBeVisible();
  await input.fill("node: cpy hrs");
  await expect(
    page.getByRole("option", { name: /Copy hours/ }).first(),
  ).toBeVisible();
  await input.press("Enter");
  await expect(page).toHaveURL(/node=cost/);
  await page.goto("/templates");
  await page.keyboard.press("Control+k");
  await expect(
    page.getByRole("option", { name: "node: Copy hours" }),
  ).toBeVisible();
});
test("settings control execution refresh, local history and mobile categories", async ({
  page,
}) => {
  await page.goto("/settings?section=security");
  const categories = page.getByRole("navigation", {
    name: "Settings categories",
  });
  await categories.getByRole("link", { name: "Execution defaults" }).click();
  await expect(
    categories.getByRole("link", { name: "Execution defaults" }),
  ).toHaveAttribute("aria-current", "page");
  await page.getByRole("combobox", { name: "Execution updates" }).click();
  await page.getByRole("option", { name: "Paused" }).click();
  await page.goto("/executions");
  await expect(
    page.getByRole("button", { name: "Resume updates" }),
  ).toBeVisible();
  await page.goto("/settings?section=security");
  await expect(page.getByText(/Local mode/)).toBeVisible();
  await page.evaluate(() =>
    localStorage.setItem("workflow:command:recent", '["test"]'),
  );
  await page.getByRole("combobox", { name: "Recent searches" }).click();
  await page.getByRole("option", { name: "Do not remember" }).click();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("workflow:command:recent")),
    )
    .toBeNull();
  await page.setViewportSize({ width: 375, height: 790 });
  await page.getByRole("combobox", { name: "Settings category" }).click();
  await page.getByRole("option", { name: "Data management" }).click();
  await expect(
    page.getByRole("button", { name: "Export preferences" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("preference import is explicit and privacy choices follow other tabs", async ({
  page,
  context,
}) => {
  await page.goto("/settings?section=security");
  const second = await context.newPage();
  await second.goto("/settings?section=data");
  const download = second.waitForEvent("download");
  await second.getByRole("button", { name: "Export preferences" }).click();
  const file = await download;
  await page.getByRole("combobox", { name: "Recent searches" }).click();
  await page.getByRole("option", { name: "Do not remember" }).click();
  second.once("dialog", (dialog) => dialog.accept());
  await second
    .getByLabel("Import preferences")
    .setInputFiles(await file.path());
  await expect(
    page.getByRole("combobox", { name: "Recent searches" }),
  ).toContainText("Remember selections");
  await second.close();
});
