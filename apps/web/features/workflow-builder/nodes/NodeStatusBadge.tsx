import {
  Ban,
  Check,
  Clock3,
  LoaderCircle,
  SkipForward,
  TriangleAlert,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import n from "./node.module.css";
import type { NodeStatus } from "./node-status";

const icons = {
  handled: TriangleAlert,
  waiting: Clock3,
  pending: Clock3,
  running: LoaderCircle,
  succeeded: Check,
  failed: X,
  skipped: SkipForward,
  cancelled: Ban,
};
export function NodeStatusBadge({
  status,
  live = false,
}: {
  status: NodeStatus;
  live?: boolean;
}) {
  const Icon = icons[status];
  const running = status === "running";
  const resolved =
    status === "succeeded" || status === "failed" || status === "handled";
  return (
    <>
      {live && (running || resolved) && (
        <motion.span
          aria-hidden="true"
          className={n.pulse}
          initial={{ scale: 1, opacity: 0.8 }}
          animate={{ scale: running ? 1.16 : 1.1, opacity: 0 }}
          transition={{
            duration: running ? 1.2 : 0.42,
            ease: "easeOut",
            repeat: running ? Infinity : 0,
          }}
        />
      )}
      <motion.span
        className={n.badge}
        data-state={status}
        initial={live && status !== "pending" ? { scale: 0.55 } : false}
        animate={{ scale: 1 }}
        transition={{ type: "spring", visualDuration: 0.18, bounce: 0.18 }}
      >
        <Icon aria-hidden="true" size={14} strokeWidth={2.5} />
        <span>{status}</span>
      </motion.span>
    </>
  );
}
