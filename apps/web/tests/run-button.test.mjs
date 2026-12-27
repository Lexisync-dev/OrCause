import { expect, test } from "bun:test";
import { TooltipProvider } from "@workflow/ui";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cancellableRunId } from "../features/workflow-builder/hooks/useRun";
import { RunButton } from "../features/workflow-builder/toolbar/RunButton";

const id = "worker-run";
function render(activeRunId, props = {}) {
  return renderToStaticMarkup(
    createElement(
      TooltipProvider,
      null,
      createElement(RunButton, {
        activeRunId,
        canRun: false,
        busy: false,
        starting: false,
        cancelling: false,
        ...props,
      }),
    ),
  );
}
test("the main toolbar offers cancellation immediately on dispatch and while queued, running or waiting", () => {
  expect(cancellableRunId(id, true)).toBe(id);
  for (const status of ["queued", "running", "waiting"]) {
    const html = render(cancellableRunId(id, false, { status }));
    expect(html).toContain('aria-label="Cancel run"');
    expect(html).not.toContain('disabled=""');
    expect(html).not.toContain('aria-label="Run workflow"');
  }
});
test("loading saved results, previews and terminal runs never expose cancellation", () => {
  expect(cancellableRunId(id, false)).toBeUndefined();
  expect(cancellableRunId(null, false, { status: "running" })).toBeUndefined();
  for (const status of ["cancelled", "succeeded", "failed"]) {
    expect(cancellableRunId(id, true, { status })).toBeUndefined();
  }
  expect(render(undefined, { canRun: true })).toContain(
    'aria-label="Run workflow"',
  );
});
test("pending toolbar actions cannot be double submitted", () => {
  expect(render(undefined, { starting: true, busy: true })).toContain(
    "Starting run",
  );
  const html = render(id, { busy: true, cancelling: true });
  expect(html).toContain("Cancelling run");
  expect(html).toContain('disabled=""');
});

test("toolbar keeps one control throughout the run lifecycle and marks pending transitions", () => {
  const states = [
    [render(undefined, { canRun: true }), "Run workflow", false],
    [render(undefined, { starting: true, busy: true }), "Starting run", true],
    [render(id), "Cancel run", false],
    [render(id, { cancelling: true, busy: true }), "Cancelling run", true],
  ];
  for (const [html, label, pending] of states) {
    expect(html.match(/<button\b/g)).toHaveLength(1);
    expect(html).toContain(`aria-busy="${pending}"`);
    expect(html).toContain(`aria-label="${label}"`);
    expect(html).not.toContain(`>${label}<`);
  }
});
