# @workflow/data-mapping

**Build mapping** is available for Set field, HTTP Request (POST, PUT, PATCH) and Respond to Webhook. Select a sample or a recorded run in the node editor. Choose a field or drag one onto an existing source or Add row. You can also enter paths without a sample. Applying replaces the previous value or body. Cancel discards the mapping edits. Use fixed value resets the body or field to an empty object after confirmation.

For a fixed JSON object, Auto-map suggests unique name and type matches for nested destinations. With no target schema it suggests the top-level fields. In Map each item mode, enter an array path. Each item gets its own `$json`. The browser samples windows of 25 items, marking mixed types and fields missing from some sampled records. Auto-map omits these fields. Change windows with Previous items and Next items. Search applies to the indexed fields for the selected source and sample window. Each source indexes up to 300 paths, with 20 shown per page. Enter a path manually when it falls outside discovery. The entire array is evaluated, up to the existing 500-item limit. Empty arrays yield an empty array. Missing sample data and conversion errors appear in the preview. A structurally valid mapping can be applied even if a sample fails. The worker evaluates actual data and enforces the node's output limits.

## Stored contract

Use `config.valueMode = "mapping"` and store the following plan as a JSON **string** in `config.value`. Omit `each` for a single object. Sample values stay out of the plan.

```json
{
  "version": 1,
  "each": "$json.lines",
  "rows": [
    { "source": "$json.sku", "target": "product.code", "transform": "trim" },
    {
      "source": "$json.qty",
      "target": "quantity",
      "transform": "number",
      "fallback": "1"
    }
  ]
}
```

With input `{"lines":[{"sku":" A ","qty":"2"},{"sku":"B"}]}`, this yields `[{"product":{"code":"A"},"quantity":2},{"product":{"code":"B"},"quantity":1}]`.

Sources are single paths in the [expression grammar](../expressions/README.md), without braces, functions or inline defaults. Use a connected upstream ID to read another output. Supported transforms are copy, trim, upper, lower, length, number, string and boolean. Boolean text must be exactly `true` or `false`. A fallback stores a JSON scalar as text, e.g. `"0"` for zero or `"\"unknown\""` for a string. It replaces missing and null values without a conversion. It cannot conceal an incompatible input type.

Limits include 16,384 plan characters, 1–32 rows, 500 items, 512 characters per source or fallback, and eight destination levels. Duplicate destinations, overlapping paths and prototype keys are rejected. Destination segments start with a letter, underscore or dollar sign. A 262,144-character work budget counts serialized row outputs plus destination overhead. Existing HTTP, webhook and Set field validation still applies.

Run `bun run --cwd packages/data-mapping test`, `bun run --cwd packages/nodes test` and `bun run --cwd apps/web test`. Deploy matching web, API and worker revisions before publishing mappings.
