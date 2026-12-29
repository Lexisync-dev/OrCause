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
    guide: "expressions",
    link: "Expression guide",
  },
  {
    title: "Control when a step retries",
    description:
      "Try two retries on an eligible transformation. Fixed delays stay the same. Exponential delays double after each failure. After the last failure, route the error to a fallback.",
    Example: Retry,
    guide: "recovery",
    link: "Failure handling",
  },
  {
    title: "Trace an order from start to finish",
    description:
      "Scrub through the sample run to see where the total changes. In the builder you can inspect the inputs and outputs of every step.",
    Example: Timeline,
    guide: "quickstart",
    link: "Run this workflow",
  },
];
export function Tour() {
  return (
    <section id="features" aria-label="Interactive features">
      {tools.map(({ title, description, Example, guide, link }) => (
        <article className={f.row} key={title}>
          <div>
            <h2>{title}</h2>
            <p>{description}</p>
            <Link href={`/orcause/docs/${guide}`} className={s.textLink}>
              {link} <ArrowUpRight size={16} />
            </Link>
          </div>
          <Example />
        </article>
      ))}
    </section>
  );
}
