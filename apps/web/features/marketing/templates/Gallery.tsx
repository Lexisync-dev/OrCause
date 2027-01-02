"use client";
import { ArrowUpRight, Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { WorkflowPreview } from "../../workflow-builder/toolbar/WorkflowPreview";
import { money, simulate } from "../playground/simulation";
import s from "../styles/site.module.css";
import g from "./gallery.module.css";
import type { Template } from "./public-templates";

const lookup = {
  label: "Customer ID",
  initial: 42,
  min: 1,
  max: 100,
  step: 1,
  unit: "",
  result: "Example lookup",
  trace: (v: number) => [
    ["Filter", `customer_id = ${v}`],
    ["Columns", "id, status"],
    ["Sort", "id descending"],
    ["Row limit", "10"],
  ],
};
const samples = {
  "notion-watch": {
    ...lookup,
    label: "Example page number",
    result: "Content update",
    trace: (v: number) => [
      ["Event", "page.content_updated"],
      ["Page ID", String(v).padStart(32, "0")],
    ],
  },
  "redis-watch": {
    ...lookup,
    label: "Order ID",
    result: "Stream entry",
    trace: (v: number) => [
      ["Stream", "orders"],
      ["Order ID", String(v)],
    ],
  },
  "redis-cache": {
    ...lookup,
    label: "Order ID",
    trace: (v: number) => [
      ["Operation", "Get"],
      ["Key", `order:${v}`],
    ],
  },
  "mongodb-watch": {
    label: "New order ID",
    initial: 101,
    min: 1,
    max: 200,
    step: 1,
    unit: "",
    result: "Example event",
    trace: (v: number) => [
      ["Source", "sales.orders"],
      ["Event", "Document inserted"],
      ["Document ID", String(v)],
    ],
  },
  "mysql-watch": {
    label: "New order ID",
    initial: 101,
    min: 1,
    max: 200,
    step: 1,
    unit: "",
    result: "Example event",
    trace: (v: number) => [
      ["Source", "sales.orders"],
      ["Event", "New row"],
      ["Row ID", String(v)],
    ],
  },
  "postgres-watch": {
    label: "New order ID",
    initial: 101,
    min: 1,
    max: 200,
    step: 1,
    unit: "",
    result: "Example event",
    trace: (v: number) => [
      ["Source", "public.orders"],
      ["Event", "New row"],
      ["Row ID", String(v)],
    ],
  },
  "mongodb-orders": lookup,
  "mysql-orders": lookup,
  "postgres-orders": lookup,
  "github-open-issues": {
    label: "Page",
    initial: 1,
    min: 1,
    max: 10,
    step: 1,
    unit: "",
    result: "Example query",
    trace: (v: number) => [
      ["Page", String(v)],
      ["Issue state", "Open"],
      ["Page size", "30"],
    ],
  },
  "github-report": {
    label: "Incident",
    initial: 1,
    min: 1,
    max: 100,
    step: 1,
    unit: "",
    result: "Example issue",
    trace: (v: number) => [
      ["Incident", String(v)],
      ["Issue preview", `Staging incident #${v}`],
    ],
  },

  "slack-message": {
    label: "Report number",
    initial: 1,
    min: 1,
    max: 20,
    step: 1,
    unit: "",
    result: "Example message",
    trace: (v: number) => [
      ["Report", String(v)],
      ["Slack preview", `Report #${v} ready`],
    ],
  },
  "slack-priority": {
    label: "Order total",
    initial: 240,
    min: 25,
    max: 300,
    step: 5,
    unit: "$",
    result: "Slack preview",
    trace: (v: number) => [
      ["Order", `$${v}`],
      ["At least $150?", v >= 150 ? "Yes" : "No"],
      ["Slack preview", v >= 150 ? "Notify" : "Skip"],
    ],
  },
  "project-cost": {
    label: "Hours",
    initial: 16,
    min: 1,
    max: 80,
    step: 1,
    unit: "",
    result: "Quote",
    trace: (v: number) => [
      ["Project estimate", `${v} h`],
      ["Hourly rate", "$75"],
      ["Quote", `$${v * 75}`],
    ],
  },
  "order-routing": {
    label: "Order total",
    initial: 240,
    min: 25,
    max: 300,
    step: 5,
    unit: "$",
    result: "Queue",
    trace: (v: number) => [
      ["Order", `$${v}`],
      ["At least $150?", v >= 150 ? "Yes" : "No"],
      ["Queue", v >= 150 ? "Priority" : "Standard"],
    ],
  },
  fulfillment: {
    label: "Quantity",
    initial: 4,
    min: 1,
    max: 20,
    step: 1,
    unit: "",
    result: "Total",
    trace: (quantity: number, giftWrap: boolean) => {
      const o = simulate({ quantity, giftWrap });
      return [
        ["Subtotal", money(o.subtotal)],
        ["Shipping", o.shippingCents ? money(o.shippingCents) : "Free"],
        ["Gift wrap", money(o.wrapCents)],
        ["Route", o.route === "review" ? "Manual review" : "Ready to ship"],
        ["Receipt", money(o.total)],
      ];
    },
  },
};

function Preview({ item }: { item: Template }) {
  const sample = samples[item.id];
  const [value, update] = useState(sample.initial);
  const [wrap, toggle] = useState(true);
  const trace = sample.trace(value, wrap);
  const reduced = useReducedMotion();
  return (
    <motion.section
      className={g.preview}
      initial={reduced ? false : { opacity: 0.7, y: 7 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div>
        <h2>{item.name}</h2>
        <p>{item.description}</p>
        <label htmlFor="sample">
          {sample.label}{" "}
          <strong>
            {sample.unit}
            {value}
          </strong>
        </label>
        <input
          type="range"
          id="sample"
          min={sample.min}
          max={sample.max}
          step={sample.step}
          value={value}
          onChange={(e) => update(e.currentTarget.valueAsNumber)}
        />
        {item.id === "fulfillment" && (
          <label>
            <input
              type="checkbox"
              checked={wrap}
              onChange={(e) => toggle(e.currentTarget.checked)}
            />
            Gift wrap
          </label>
        )}
        <a className={s.primary} href={`/templates?id=${item.id}`}>
          Open template <ArrowUpRight size={16} />
        </a>
        <small>Opens with the original sample inputs.</small>
      </div>
      <div className={g.trace}>
        <h3>Sample run</h3>
        <ol>
          {trace.map(([label, amount]) => (
            <li key={label}>
              <Check size={15} />
              {label}
              <code>{amount}</code>
            </li>
          ))}
        </ol>
        <output htmlFor="sample">
          {sample.result}
          <strong>{trace[trace.length - 1][1]}</strong>
        </output>
      </div>
    </motion.section>
  );
}
export function Gallery({ templates }: { templates: Template[] }) {
  const [category, filter] = useState("All");
  const [item, select] = useState(templates[0]);
  useEffect(() => {
    function sync() {
      const next = templates.find((t) => t.id === location.hash.slice(1));
      if (next) {
        filter("All");
        select(next);
      }
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [templates]);
  return (
    <>
      <fieldset className={g.filters}>
        <legend className="sr-only">Template category</legend>
        {["All", ...new Set(templates.map((t) => t.category))].map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={category === name}
            onClick={() => {
              filter(name);
              const next = templates.find((t) => t.category === name);
              if (next) select(next);
            }}
          >
            {name}
          </button>
        ))}
      </fieldset>
      <div className={g.gallery}>
        {templates
          .filter((t) => category === "All" || category === t.category)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={t.name}
              onClick={() => select(t)}
              aria-pressed={item.id === t.id}
            >
              <WorkflowPreview
                nodes={t.nodes}
                edges={t.edges}
                symbolSize={38}
              />
              <span>
                {t.name}
                <small>{t.nodes.length} nodes</small>
              </span>
            </button>
          ))}
      </div>
      <Preview item={item} key={item.id} />
    </>
  );
}
