import { ArrowUpRight, Play } from "lucide-react";
import s from "../styles/site.module.css";
import { CircuitScene } from "./CircuitScene";
import h from "./hero.module.css";
export function Hero({
  start,
  running,
}: {
  start: () => void;
  running: boolean;
}) {
  return (
    <section className={h.hero}>
      <CircuitScene />
      <h1>
        Workflow automation
        <br />
        for engineers.
      </h1>
      <p>
        Connect APIs, route data and debug each step on your own infrastructure.
        Run a sample order right here.
      </p>
      <div className={s.actions}>
        <button
          type="button"
          onClick={start}
          disabled={running}
          className={s.primary}
        >
          <Play size={16} fill="currentColor" />
          {running ? "Running sample…" : "Run sample order"}
        </button>
        <a href="/builder?workflow=new" className={s.secondary}>
          Start building
          <ArrowUpRight size={16} />
        </a>
      </div>
    </section>
  );
}
