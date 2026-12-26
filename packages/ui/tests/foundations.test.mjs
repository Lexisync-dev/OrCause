import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { cn, PageControls, ResourceState, SearchField } from "../src/index";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
function luminance(hex) {
  const [r, g, b] = hex.match(/../g).map((pair) => {
    const value = Number.parseInt(pair, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const selector of [":root", ".dark"]) {
  test(`core text and control contrast in ${selector}`, () => {
    const block = css.split(`${selector} {`)[1].split("}")[0];
    const tokens = Object.fromEntries(
      [...block.matchAll(/--([\w-]+):\s*#([\da-f]{6});/gi)].map(
        ([, name, hex]) => [name, luminance(hex)],
      ),
    );
    function check(a, b, min = 4.5) {
      const x = tokens[a],
        y = tokens[b];
      expect(
        (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05),
        `${a} on ${b}`,
      ).toBeGreaterThanOrEqual(min);
    }
    for (const surface of ["background", "card", "popover"]) {
      for (const role of [
        "foreground",
        "muted-foreground",
        "primary",
        "success",
        "warning",
        "destructive",
        "execution-active",
        "syntax-keyword",
        "syntax-field",
      ])
        check(role, surface);
      check("input", surface, 3);
      check("ring", surface, 3);
    }
    for (const tone of ["primary", "secondary", "destructive"])
      check(`${tone}-foreground`, tone);
  });
}
test("numbered and cursor controls expose ranges and disable unavailable actions", () => {
  const props = {
    page: 1,
    pageSize: 12,
    label: "Workflows",
    onPageChange: () => {},
  };
  expect(render(h(PageControls, { ...props, total: 12 }))).toBe("");
  const last = render(h(PageControls, { ...props, total: 13, page: 2 }));
  expect(last).toContain("13–13 of 13");
  expect(last).toMatch(/aria-label="Next page" disabled/);
  const more = render(
    h(PageControls, {
      label: "Runs",
      busy: true,
      loaded: 50,
      onMore: () => {},
      moreLabel: "Older runs",
    }),
  );
  expect(more).toContain("50 loaded");
  expect(more).toContain("disabled");
});
test("search and resource feedback provide accessible labels and live roles", () => {
  expect(render(h(SearchField, { label: "Search runs" }))).toContain(
    'aria-label="Search runs"',
  );
  for (const state of ["loading", "empty", "error"]) {
    expect(render(h(ResourceState, { state, title: "Runs" }))).toContain(
      state === "error" ? 'role="alert"' : 'role="status"',
    );
  }
});

test("consumer classes override custom control and typography defaults", () => {
  expect(
    cn(
      "text-page text-primary mb-section shadow-control h-control",
      "text-sm mb-0 shadow-none h-12",
    ),
  ).toBe("text-primary text-sm mb-0 shadow-none h-12");
});
