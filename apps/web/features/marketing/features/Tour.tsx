import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import s from "../styles/site.module.css";
import { Mapping, Retry, Timeline } from "./Examples";
import f from "./tour.module.css";

const tools = [
  {
    title: "Map fields as you type",
    description:
      "Use expressions to pull values from a payload. Edit the order ID or quantity and see the message change.",
    Example: Mapping,
  },
  {
    title: "Recover from a failed request",
    description:
      "Give a busy service time to recover. In this simulation, two requests return 503 before the third succeeds.",
    Example: Retry,
  },
  {
    title: "Trace an order from start to finish",
    description:
      "Scrub through the sample run to see where the total changes. In the builder you can inspect the inputs and outputs of every step.",
    Example: Timeline,
  },
];
export function Tour() {
  return (
    <section id="features" className={s.section}>
      <div className={f.heading}>
        <h2>Inside a workflow</h2>
        <Link className={s.textLink} href="/orcause/use-cases">
          Explore templates <ArrowUpRight size={16} />
        </Link>
      </div>
      {tools.map(({ title, description, Example }) => (
        <article className={f.row} key={title}>
          <div>
            <h3>{title}</h3>
            <p>{description}</p>
          </div>
          <Example />
        </article>
      ))}
    </section>
  );
}
