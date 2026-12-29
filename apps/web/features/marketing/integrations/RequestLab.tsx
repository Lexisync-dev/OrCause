"use client";
import { ArrowRight, Check, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Glyph } from "../../workflow-builder/nodes/NodeGlyph";
import { CodeSample } from "../docs/CodeSample";
import { conversion } from "../insights/conversion";
import i from "./integrations.module.css";

export function RequestLab() {
  const [quantity, change] = useState(3);
  const [failed, fail] = useState(false);
  const [includeBody, showBody] = useState(true);
  const body = { quantity, unitPrice: 25 };
  const response = failed
    ? {
        error: {
          code: "NODE_FAILED",
          message: "Node execution failed.",
          nodeKey: "create",
        },
      }
    : includeBody
      ? { status: 201, body: { total: quantity * 25 } }
      : { status: 201 };
  const input = JSON.stringify(body, null, 2);
  const output = JSON.stringify(response, null, 2);
  return (
    <section className={i.lab} aria-label="Order integration simulator">
      <div className={i.bar}>
        <h2>Forward an order</h2>
        <span>Local simulation · No requests sent</span>
      </div>
      <div className={i.flow} onChange={() => conversion("example_run")}>
        <div>
          <h3>
            <Glyph kind="webhook" />
            Webhook Trigger
          </h3>
          <p>Receive a POST from the shop.</p>
          <label>
            Quantity
            <select
              value={quantity}
              onChange={(e) => change(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <CodeSample label="Incoming body" key={input} code={input} />
        </div>
        <ArrowRight aria-hidden="true" />
        <div>
          <h3>
            <Glyph kind="httpRequest" />
            HTTP Request
          </h3>
          <p>Send the object to an approved API.</p>
          <label>
            API response
            <select
              value={failed ? "503" : "201"}
              onChange={(e) => fail(e.target.value === "503")}
            >
              <option value="201">201 Created</option>
              <option value="503">503 Unavailable</option>
            </select>
          </label>
          <CodeSample label="Body expression" code="{{ $json.body }}" />
          <label className={i.toggle}>
            <input
              type="checkbox"
              checked={includeBody}
              disabled={failed}
              onChange={(e) => showBody(e.target.checked)}
            />
            Include JSON response
          </label>
        </div>
        <ArrowRight aria-hidden="true" />
        <div>
          <h3>
            <Glyph kind="output" />
            Output
          </h3>
          <p>
            {failed
              ? "Handle the separate error output."
              : "Inspect the successful response."}
          </p>
          <output data-failed={failed}>
            {failed ? <TriangleAlert size={17} /> : <Check size={17} />}
            {failed ? "Error branch" : "Success branch"}
          </output>
          <CodeSample label="Node output" key={output} code={output} />
        </div>
      </div>
    </section>
  );
}
