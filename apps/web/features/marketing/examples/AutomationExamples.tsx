"use client";
import { ArrowUpRight, Headphones, Package, Receipt } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { conversion } from "../insights/conversion";
import s from "../styles/site.module.css";
import e from "./examples.module.css";
import { scenarios } from "./scenarios";

const icons = [Package, Receipt, Headphones];
export function AutomationExamples() {
  const [choice, choose] = useState(0);
  const sample = scenarios[choice];
  const [amount, setAmount] = useState<number>(sample.initial);
  const reduced = useReducedMotion();
  const matched = sample.matches(amount);
  return (
    <section className={s.section} id="features">
      <div className={e.heading}>
        <h2>What would you automate?</h2>
        <Link href="/orcause/features" className={s.textLink}>
          Explore features <ArrowUpRight size={16} />
        </Link>
      </div>
      <fieldset className={e.choices}>
        <legend className="sr-only">Automation examples</legend>
        {scenarios.map((item, index) => {
          const Icon = icons[index];
          return (
            <button
              type="button"
              key={item.name}
              aria-pressed={choice === index}
              onClick={() => {
                if (choice !== index) {
                  choose(index);
                  setAmount(item.initial);
                  conversion("example_run");
                }
              }}
            >
              <Icon size={17} />
              {item.name}
            </button>
          );
        })}
      </fieldset>
      <motion.div
        key={sample.name}
        className={e.workbench}
        initial={reduced ? false : { opacity: 0.65 }}
        animate={{ opacity: 1 }}
      >
        <div>
          <h3>{sample.title}</h3>
          <p>{sample.rule}. Adjust the sample to see which path runs.</p>
          <label htmlFor="example-amount">
            {sample.label}
            <strong>
              {amount} {sample.unit}
            </strong>
          </label>
          <input
            id="example-amount"
            aria-valuetext={`${amount} ${sample.unit}`}
            type="range"
            min={0}
            max={sample.max}
            value={amount}
            onChange={(event) => setAmount(event.target.valueAsNumber)}
            onPointerUp={() => conversion("example_run")}
            onKeyUp={(event) => {
              if (
                event.key.startsWith("Arrow") ||
                event.key === "Home" ||
                event.key === "End"
              )
                conversion("example_run");
            }}
          />
          <div className={e.ticks}>
            <span>0</span>
            <span>{sample.max}</span>
          </div>
        </div>
        <div className={e.diagram}>
          <div>{sample.trigger}</div>
          <div className={e.test}>Condition</div>
          <div className={e.routes}>
            <span data-active={matched}>{sample.alert}</span>
            <span data-active={!matched}>{sample.normal}</span>
          </div>
        </div>
        <div className={e.outcome}>
          <p>Sample output</p>
          <output aria-live="polite" htmlFor="example-amount">
            {matched ? sample.alert : sample.normal}
          </output>
          <pre>{JSON.stringify(sample.result(amount, matched), null, 2)}</pre>
        </div>
      </motion.div>
    </section>
  );
}
