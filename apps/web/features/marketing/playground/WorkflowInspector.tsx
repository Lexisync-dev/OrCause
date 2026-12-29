"use client";
import { X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { Template } from "../templates/public-templates";
import d from "./scene.module.css";
import type { Result } from "./simulation";

const FullGraph = dynamic(() => import("./FullGraph"), {
  ssr: false,
  loading: ({ error }) => (
    <p role="status">
      {error ? "Graph unavailable. Inspect the steps below." : "Loading graph…"}
    </p>
  ),
});
export function WorkflowInspector({
  template,
  result,
  initialId,
  onClose,
}: {
  template: Template;
  result: Result;
  initialId: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState(initialId);
  const frame = result.frames[selected];
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      aria-labelledby="graph-title"
      className={d.dialog}
      ref={ref}
      onCancel={onClose}
    >
      <header>
        <h2 id="graph-title">Order fulfillment</h2>
        <span>
          {template.nodes.length} nodes · {template.edges.length} connections
        </span>
        <button type="button" aria-label="Close graph" onClick={onClose}>
          <X />
        </button>
      </header>
      <FullGraph
        template={template}
        result={result}
        selected={selected}
        select={select}
      />
      <section>
        <label>
          Inspect step{" "}
          <select value={selected} onChange={(e) => select(e.target.value)}>
            {template.nodes.map((n) => (
              <option value={n.id} key={n.id}>
                {n.label}
                {result.frames[n.id].output ? "" : " (skipped)"}
              </option>
            ))}
          </select>
        </label>
        {frame.output ? (
          <div className={d.data}>
            <div>
              Sample input<pre>{JSON.stringify(frame.input, null, 2)}</pre>
            </div>
            <div>
              Sample output<pre>{JSON.stringify(frame.output, null, 2)}</pre>
            </div>
          </div>
        ) : (
          <p role="status">Skipped. The order followed the other branch.</p>
        )}
      </section>
    </dialog>
  );
}
