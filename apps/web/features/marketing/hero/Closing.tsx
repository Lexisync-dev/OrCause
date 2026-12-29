import { ArrowUpRight } from "lucide-react";
import { BranchMark } from "../brand/Brand";
import s from "../styles/site.module.css";
import { CircuitScene } from "./CircuitScene";
import h from "./hero.module.css";
export function Closing() {
  return (
    <section className={h.closing}>
      <CircuitScene closing />
      <div>
        <BranchMark />
      </div>
      <h2>What will you automate?</h2>
      <nav className={s.actions} aria-label="Get started">
        <a className={s.primary} href="/builder?workflow=order-starter">
          Open in builder <ArrowUpRight size={16} />
        </a>
        <a className={s.secondary} href="/orcause/use-cases">
          Explore templates
        </a>
      </nav>
    </section>
  );
}
