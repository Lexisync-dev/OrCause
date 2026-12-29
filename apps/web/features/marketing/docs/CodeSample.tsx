"use client";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import d from "./docs.module.css";
export function CodeSample({ label, code }: { label: string; code: string }) {
  const [copied, report] = useState("");
  return (
    <div className={d.sample}>
      <div>
        <span>{label}</span>
        <button
          type="button"
          aria-label={`Copy ${label}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              report("Copied");
            } catch {
              report("Select the text to copy");
            }
          }}
        >
          {copied === "Copied" ? <Check size={15} /> : <Copy size={15} />}
          <span role="status">{copied || "Copy"}</span>
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}
