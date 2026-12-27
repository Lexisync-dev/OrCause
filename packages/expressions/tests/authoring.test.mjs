import { expect, test } from "bun:test";
import {
  compileItemReference,
  completeFields,
  evaluateExpression,
  formatExpression,
  inspectExpression,
  remapExpression,
  validateExpression,
  validateMappingSource,
} from "../src";

const ctx = {
  json: { n: 0, b: false, s: "", nil: null, "??}}": "yes", abc: 1 },
  execution: { id: "test" },
};
test("defaults only replace null and absent fields", () => {
  for (const key of ["n", "b", "s"])
    expect(evaluateExpression(`{{ $json.${key} ?? 99 }}`, ctx)).toBe(
      ctx.json[key],
    );
  expect(evaluateExpression('{{ upper($json.nil) ?? "empty" }}', ctx)).toBe(
    "empty",
  );
  expect(evaluateExpression("{{ $json.missing ?? false }}", ctx)).toBe(false);
  expect(evaluateExpression('{{ $json["??}}"] ?? 1 }}', ctx)).toBe("yes");
  expect(evaluateExpression('{{ $json.nil ?? "x\\"}}y" }}', ctx)).toBe('x"}}y');
  expect(() => evaluateExpression("{{ $json.n.x ?? 0 }}", ctx)).toThrow();
  expect(() => evaluateExpression("{{ trim($json.n) ?? 0 }}", ctx)).toThrow();
  for (const literal of [
    "{}",
    "[]",
    "1e999",
    "$json",
    "false ?? true",
    '"\\u0000"',
    "fn()",
  ])
    expect(() => validateExpression(`{{ $json.n ?? ${literal} }}`)).toThrow();
  expect(() => validateMappingSource("$json.nil ?? 2")).toThrow();
  expect(() => compileItemReference("{{ $item.a ?? 2 }}")).toThrow();
});
test("formatter and diagnostics respect literal text and quoted delimiters", () => {
  const text = ' {{ $json["??}}"]}}  {{  $json.n   }} ';
  expect(formatExpression(text)).toBe(' {{ $json["??}}"] }}  {{ $json.n }} ');
  const bad = `${text}{{ bad }}`;
  const { issue } = inspectExpression(bad);
  expect(bad.slice(issue.from, issue.to)).toBe("{{ bad }}");
  expect(
    inspectExpression("A {{ $node['no'].json ?? 1 }} B", []).issue.from,
  ).toBe(2);
  expect(inspectExpression(text).ranges.length).toBe(2);
});
test("function completion works inside one argument", () => {
  const source = "{{ length($json.a";
  expect(completeFields(source, source.length, ctx, [])[0].insert).toBe(
    ".abc)",
  );
  expect(
    completeFields(`${source}) }}`, source.length, ctx, [])[0].insert,
  ).toBe(".abc");
});

test("copies functions without rewriting literal fallback text", () => {
  const value =
    "{{ upper($node['source'].json.name) ?? \"{{ $node['source'].json }}\" }}";
  expect(remapExpression(value, new Map([["source", "next"]]))).toBe(
    value.replace("source", "next"),
  );
});
