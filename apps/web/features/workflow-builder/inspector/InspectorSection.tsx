import { motionTiming } from "@workflow/ui";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { type ReactNode, useState } from "react";
import styles from "./inspector.module.css";

export function InspectorSection({
  icon: Icon,
  title,
  summary,
  expanded,
  children,
}: {
  icon: LucideIcon;
  title: string;
  summary?: string;
  expanded?: boolean;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const [visible, show] = useState(!!expanded);
  return (
    <details
      className={styles.section}
      open={expanded}
      onToggle={(e) => show(e.currentTarget.open)}
    >
      <summary>
        <Icon size={15} />
        <span>
          {title}
          {summary && <small>{summary}</small>}
        </span>
        <ChevronRight size={14} />
      </summary>
      <motion.div
        initial={false}
        animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : -4 }}
        transition={{ duration: reduced ? 0 : motionTiming.fast }}
        className={styles.fields}
      >
        {children}
      </motion.div>
    </details>
  );
}
