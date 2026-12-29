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

const attempts = [
  { delay: "Initial request", code: "503", ms: 0 },
  { delay: "After 1s", code: "503", ms: 1000 },
  { delay: "After 2s", code: "200 OK", ms: 2000 },
];
export function Retry() {
  const [count, set] = useState(0);
  const reduced = useReducedMotion();
  const running = count > 0 && count < attempts.length;
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => set(count + 1), attempts[count].ms);
    return () => clearTimeout(timer);
  }, [count, running]);
  return (
    <div className={f.block}>
      <ol className={f.retries} aria-label="Retry timeline">
        {attempts.map(({ delay, code }, i) => (
          <li key={delay}>
            <span>{delay}</span>
            {i < count ? (
              <motion.strong
                key={count > i ? "done" : "idle"}
                initial={{ opacity: 0.4 }}
                animate={{ opacity: 1 }}
              >
                {code === "503" ? (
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
