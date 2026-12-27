import { expect, test } from "bun:test";
import {
  compareSamples,
  expandSnippet,
  signatureAt,
} from "../src/studio-tools";

test("functions wrap valid paths and never splice arbitrary text", () => {
  expect(expandSnippet("upper", "{{ $json.tag }}")).toBe(
    "{{ upper($json.tag) }}",
  );
  expect(expandSnippet("length", "{{ fn() }}")).toBe("{{ length($json) }}");
  expect(signatureAt("{{ length($json.abc) }}", 11)).toContain("array");
  expect(signatureAt("length(", 7)).toBeUndefined();
});
test("comparison keeps failures local and bounds the sample set", () => {
  const compare = (data) =>
    compareSamples(JSON.stringify(data), "{{ $json.value ?? 8 }}", "a", []);
  expect(
    compare([{ value: 0 }, { value: null }, {}]).results.map((r) => r.text),
  ).toEqual(["0", "8", "8"]);
  for (const values of [
    [],
    [false],
    Array(11).fill({}),
    [{ a: "x".repeat(33000) }],
  ])
    expect(compare(values).error).toBeTruthy();
  expect(
    compareSamples('[{},{"value":4}]', "{{ $json.value }}", "a", []).results[0]
      .error,
  ).toBeTruthy();
});
