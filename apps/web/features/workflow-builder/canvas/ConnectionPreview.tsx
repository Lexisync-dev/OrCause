import { motionTiming } from "@workflow/ui";
import {
  type ConnectionLineComponentProps,
  getBezierPath,
} from "@xyflow/react";
import { motion, useReducedMotion } from "motion/react";
import styles from "./connection.module.css";

export function ConnectionPreview({
  fromX,
  fromY,
  fromPosition,
  toX,
  toY,
  toPosition,
  connectionStatus,
}: ConnectionLineComponentProps) {
  const reduced = useReducedMotion();
  const [path] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    sourcePosition: fromPosition,
    targetX: toX,
    targetY: toY,
    targetPosition: toPosition,
  });
  return (
    <g
      className={styles.preview}
      data-validity={connectionStatus ?? "pending"}
      pointerEvents="none"
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {!reduced && connectionStatus !== "invalid" && (
        <motion.path
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeLinecap="round"
          initial={{ pathLength: 0.08, pathSpacing: 1, pathOffset: -0.08 }}
          animate={{ pathOffset: 1 }}
          transition={{ duration: 0.72, repeat: Infinity, ease: "linear" }}
        />
      )}
      <motion.circle
        cx={toX}
        cy={toY}
        initial={false}
        animate={{ r: connectionStatus === "valid" ? 8 : 5 }}
        transition={{ duration: reduced ? 0 : motionTiming.fast }}
        stroke="currentColor"
        strokeWidth={2}
        fill="var(--card)"
      />
    </g>
  );
}
