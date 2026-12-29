import {
  Gift,
  ReceiptText,
  ScanSearch,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { useInView } from "motion/react";
import { useRef } from "react";
import d from "./scene.module.css";
import { money, type Result } from "./simulation";

export function WorkflowDiagram({
  result,
  phase,
  onSelect,
}: {
  result: Result;
  phase: number;
  onSelect: (id: string) => void;
}) {
  const { order, subtotal, shippingCents, wrapCents, route, total } = result;
  const diagram = useRef<HTMLDivElement>(null);
  const visible = useInView(diagram);
  const decisions = [
    {
      Icon: Truck,
      label: "Shipping",
      rule: "Free ≥ $100",
      text: shippingCents ? money(shippingCents) : "Free",
      id: shippingCents ? "standard" : "free",
    },
    {
      Icon: Gift,
      label: "Gift wrap",
      rule: "If requested",
      text: wrapCents ? money(wrapCents) : "None",
      id: wrapCents ? "gift" : "plain",
    },
    {
      Icon: ScanSearch,
      label: "Review",
      rule: "From $500",
      text: route === "review" ? "Manual review" : "Ready to ship",
      id: route === "review" ? "hold" : "ready",
    },
  ];
  return (
    <div ref={diagram} className={d.diagram} data-paused={!visible}>
      <svg
        aria-hidden="true"
        viewBox="0 0 900 350"
        preserveAspectRatio="none"
        className={d.paths}
      >
        {[
          "M450 42 V70 Q450 91 428 91 H172 Q150 91 150 113 V175",
          "M450 42 V175",
          "M450 42 V70 Q450 91 472 91 H728 Q750 91 750 113 V175",
          "M150 175 V232 Q150 254 172 254 H428 Q450 254 450 276 V310",
          "M450 175 V310",
          "M750 175 V232 Q750 254 728 254 H472 Q450 254 450 276 V310",
        ].map((path, i) => (
          <g key={path} data-active={phase >= (i < 3 ? 2 : 3)}>
            <path d={path} />
            <path d={path} className={d.pulse} pathLength={100} />
          </g>
        ))}
      </svg>
      <button
        type="button"
        className={d.order}
        onClick={() => onSelect(phase < 1 ? "order" : "subtotal")}
      >
        <ShoppingBag />
        <span>
          New order<code>{phase < 1 ? order.orderId : money(subtotal)}</code>
        </span>
      </button>
      <div className={d.branches}>
        {decisions.map(({ Icon, id, label, text, rule }) => (
          <button
            type="button"
            key={label}
            data-active={phase >= 2}
            onClick={() => onSelect(id)}
          >
            <Icon />
            <span>
              {label}
              <code>{phase >= 2 ? text : rule}</code>
            </span>
          </button>
        ))}
      </div>
      <button
        type="button"
        data-active={phase >= 3}
        className={d.receipt}
        onClick={() => onSelect("receipt")}
      >
        <ReceiptText />
        <span>
          Receipt<code>{phase >= 3 ? money(total) : "Order total"}</code>
        </span>
      </button>
    </div>
  );
}
