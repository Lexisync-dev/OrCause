import { ArrowRight, CodeXml } from "lucide-react";
import s from "../styles/site.module.css";
import { CircuitScene } from "./CircuitScene";
import h from "./hero.module.css";
export function Hero() {
  return (
    <section className={h.hero}>
      <CircuitScene />
      <h1>
        Workflow automation
        <br />
        for engineers.
      </h1>
      <p>
        Build workflows visually, follow the data through every branch, and
        retry failed steps on your own infrastructure.
      </p>
      <div className={s.actions}>
        <a href="#demo" className={s.primary}>
          Try a workflow <ArrowRight size={17} />
        </a>
        <a href="/builder?workflow=new" className={s.secondary}>
          <CodeXml size={18} />
          Start building
        </a>
      </div>
    </section>
  );
}
