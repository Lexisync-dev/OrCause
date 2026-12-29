"use client";

import { Braces, Check, Play, RotateCcw, TriangleAlert } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { defaultOrder, money, simulate } from "../playground/simulation";
import f from "./tour.module.css";

export function Mapping() {
  const [id, setId] = useState("ORD-1042");
  const [quantity, update] = useState(4);
  return (
    <div className={f.block}>
      <div className={f.fields}>
        <label>
          Order ID
          <input
            maxLength={20}
            value={id}
            onChange={(e) => setId(e.target.value)}
          />
        </label>
        <label>
          Quantity
          <select
            value={quantity}
            onChange={(e) => update(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option value={n} key={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={f.expression}>
        <Braces size={17} />
        <code>{"{{ $json.orderId }} × {{ $json.quantity }}"}</code>
      </div>
      <output className={f.response} aria-label="Mapped JSON">
        {JSON.stringify({ text: `${id} × ${quantity}` }, null, 2)}
      </output>
    </div>
  );
}

export function Retry() {
  const [exponential, setExponential] = useState(true);
  const attempts = [
    { name: "First attempt", delay: "First attempt", code: "Failed" },
    { name: "Retry 1", delay: "Retry 1 · after 1s", code: "Failed" },
    {
      name: "Retry 2",
      delay: exponential ? "Retry 2 · after 2s" : "Retry 2 · after 1s",
      code: "Error output",
    },
  ];
  const [count, set] = useState(0);
  const reduced = useReducedMotion();
  const running = count > 0 && count < attempts.length;
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(
      () => set(count + 1),
      exponential && count === 2 ? 2000 : 1000,
    );
    return () => clearTimeout(timer);
  }, [count, running, exponential]);
  return (
    <div className={f.block}>
      <label className={f.backoff}>
        Retry delay
        <select
          disabled={running}
          value={exponential ? "double" : "fixed"}
          onChange={(e) => {
            set(0);
            setExponential(e.target.value === "double");
          }}
        >
          <option value="double">Exponential</option>
          <option value="fixed">Fixed</option>
        </select>
      </label>
      <ol className={f.retries} aria-label="Retry timeline">
        {attempts.map(({ name, delay, code }, i) => (
          <li key={name}>
            <span>{delay}</span>
            {i < count ? (
              <motion.strong
                initial={reduced ? false : { opacity: 0.4 }}
                animate={{ opacity: 1 }}
              >
                {code === "Failed" ? (
                  <TriangleAlert size={15} />
                ) : (
                  <Check size={16} />
                )}
                {code}
              </motion.strong>
            ) : (
              <span>Waiting</span>
            )}
          </li>
        ))}
      </ol>
      <button
        type="button"
        className={f.simulate}
        disabled={running}
        onClick={() => set(reduced ? 3 : 1)}
      >
        {count ? <RotateCcw size={15} /> : <Play size={14} />}{" "}
        {running ? "Retrying…" : count ? "Replay retries" : "Simulate retries"}
      </button>
      <span aria-live="polite" className="sr-only">
        {count > 0 && `Attempt ${count} returned ${attempts[count - 1].code}`}
      </span>
    </div>
  );
}

const sample = simulate(defaultOrder);
const milestones = [
  ["New order", sample.order.orderId],
  ["Subtotal", money(sample.subtotal)],
  ["Shipping", "Free"],
  ["Gift wrap", money(sample.wrapCents)],
  ["Review", "Ready to ship"],
  ["Receipt", money(sample.total)],
];
export function Timeline() {
  const [current, set] = useState(3);
  return (
    <div className={f.block}>
      <div className={f.selected}>
        <span>{milestones[current][0]}</span>
        <output>{milestones[current][1]}</output>
      </div>
      <div className={f.track}>
        {milestones.map(([label], i) => (
          <button
            key={label}
            type="button"
            onClick={() => set(i)}
            aria-label={label}
            title={label}
            aria-pressed={current === i}
          >
            <motion.span
              animate={{
                scaleY: i === current ? 1 : 0.58,
                opacity: i > current ? 0.4 : 1,
              }}
            />
          </button>
        ))}
      </div>
      <input
        type="range"
        aria-label="Sample execution step"
        aria-valuetext={milestones[current].join(", ")}
        min="0"
        max={milestones.length - 1}
        value={current}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
      <div className={f.ends}>
        <span>New order</span>
        <span>Receipt</span>
      </div>
    </div>
  );
}
