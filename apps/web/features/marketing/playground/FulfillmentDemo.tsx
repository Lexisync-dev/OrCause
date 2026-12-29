"use client";
import { ArrowUpRight, Expand, Play, RotateCcw } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useSceneProgress } from "../hero/useSceneProgress";
import s from "../styles/site.module.css";
import type { Template } from "../templates/public-templates";
import d from "./scene.module.css";
import { defaultOrder, money, simulate } from "./simulation";
import { WorkflowDiagram } from "./WorkflowDiagram";
import { WorkflowInspector } from "./WorkflowInspector";

const scenes = [
  [
    "A new order arrives",
    "Start with the order ID, quantity, unit price and gift wrap preference.",
  ],
  [
    "Calculate the subtotal",
    "Multiply the quantity by $32. Keep the result in cents for precise totals.",
  ],
  [
    "Follow three branches",
    "Shipping, packaging and review each get the same subtotal.",
  ],
];
export function FulfillmentDemo({ template }: { template: Template }) {
  const { scene, scrollYProgress, index } = useSceneProgress();
  const [input, edit] = useState(defaultOrder);
  const [step, inspect] = useState<string | null>(null);
  const [run, setRun] = useState<number | null>(null);
  const reduced = useReducedMotion();
  const running = run !== null && run < 3;
  const phase = running ? run : index;
  const result = simulate(input);
  const guide = [
    JSON.stringify(result.order, null, 2),
    `${input.quantity} × $32 = ${money(result.subtotal)}`,
    `Shipping   ${money(result.shippingCents)}\nGift wrap  ${money(result.wrapCents)}\nRoute      ${result.route}`,
  ];
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setRun(run + 1), 650);
    return () => clearTimeout(timer);
  }, [run, running]);
  function change(order: typeof defaultOrder) {
    setRun(null);
    edit(order);
  }
  return (
    <section className={d.scene} ref={scene} aria-label="Order fulfillment">
      <div id="demo" className={d.anchor} />
      <div className={d.stage}>
        <WorkflowDiagram result={result} phase={phase} onSelect={inspect} />
        <div className={d.panel}>
          <motion.div
            className={d.progress}
            style={{ scaleX: scrollYProgress }}
          />
          {index < 3 ? (
            <div className={d.guide}>
              <motion.div
                key={index}
                initial={{ opacity: 0.55 }}
                animate={{ opacity: 1 }}
              >
                <h2>{scenes[index][0]}</h2>
                <p>{scenes[index][1]}</p>
              </motion.div>
              <pre>{guide[index]}</pre>
              <a href="#demo" className={s.textLink}>
                Skip to demo
              </a>
            </div>
          ) : (
            <>
              <div className={d.controls}>
                <div>
                  <h2>Try order fulfillment</h2>
                  <label>
                    Quantity{" "}
                    <input
                      type="range"
                      min="1"
                      max="20"
                      value={input.quantity}
                      onChange={(e) =>
                        change({ ...input, quantity: e.target.valueAsNumber })
                      }
                    />
                    <strong>{input.quantity}</strong>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={input.giftWrap}
                      onChange={(e) =>
                        change({ ...input, giftWrap: e.target.checked })
                      }
                    />
                    Gift wrap (+$3.50)
                  </label>
                </div>
                <dl>
                  <div>
                    <dt>Subtotal</dt>
                    <dd>{money(result.subtotal)}</dd>
                  </div>
                  <div>
                    <dt>Shipping</dt>
                    <dd>
                      {result.shippingCents
                        ? money(result.shippingCents)
                        : "Free"}
                    </dd>
                  </div>
                  <div>
                    <dt>Gift wrap</dt>
                    <dd>{money(result.wrapCents)}</dd>
                  </div>
                  <div>
                    <dt>{run === 3 ? "Receipt" : "Estimate"}</dt>
                    <dd>{money(result.total)}</dd>
                  </div>
                </dl>
                <div>
                  <button
                    type="button"
                    className={s.primary}
                    disabled={running}
                    onClick={() => setRun(reduced ? 3 : 0)}
                  >
                    <Play size={15} />
                    {running
                      ? "Running…"
                      : run === 3
                        ? "Replay workflow"
                        : "Run workflow"}
                  </button>
                  <div className={d.tools}>
                    <button type="button" onClick={() => inspect("order")}>
                      <Expand size={15} />
                      Full graph
                    </button>
                    <button type="button" onClick={() => change(defaultOrder)}>
                      <RotateCcw size={14} />
                      Reset
                    </button>
                  </div>
                  <p role="status">
                    {running
                      ? scenes[run][0]
                      : run === 3
                        ? `Complete · ${result.route === "review" ? "Manual review" : "Ready to ship"}`
                        : "Local simulation"}
                  </p>
                </div>
              </div>
              <div className={d.handoff}>
                <span>
                  Preview edits stay here. The builder opens an unsaved copy
                  with the original inputs.
                </span>
                <a
                  href="/builder?workflow=order-starter"
                  className={s.textLink}
                >
                  Open in builder <ArrowUpRight size={16} />
                </a>
              </div>
            </>
          )}
        </div>
      </div>
      <div className={d.space} />
      {step && (
        <WorkflowInspector
          template={template}
          result={result}
          initialId={step}
          onClose={() => inspect(null)}
        />
      )}
    </section>
  );
}
