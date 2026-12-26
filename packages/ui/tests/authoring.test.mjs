import { expect, test } from "bun:test";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  Choice,
  ChoiceOption,
  JsonEditor,
  NumberField,
  SecretInput,
} from "../src/index";

const change = () => {};
test("empty options preserve form values and selected labels", () => {
  const html = render(
    h(
      Choice,
      { value: "", name: "status", onValueChange: change },
      h(ChoiceOption, { value: "" }, "All states"),
    ),
  );
  expect(html).toContain("All states");
  expect(html).toContain('name="status" value=""');
});
test("secrets are masked and number steppers respect limits", () => {
  expect(render(h(SecretInput))).toContain('type="password"');
  const html = render(h(NumberField, { value: "0", onValueChange: change }));
  expect(html).toMatch(/disabled="" aria-label="Decrease"/);
});
test("invalid JSON stays editable and highlighting escapes markup", () => {
  const view = (value) =>
    render(h(JsonEditor, { value, onValueChange: change }));
  expect(view("{")).toContain("Invalid JSON");
  expect(view(JSON.stringify({ text: "<script>" }))).not.toContain("<script>");
});
