import {
  BaseEdge,
  type EdgeProps,
  getBezierPath,
  getSmoothStepPath,
  useViewportStore,
} from "@xyflow/react";
import { Plus } from "lucide-react";
import s from "../nodes/node.module.css";
import { detour } from "./edge-routing";

export function ExecutionEdge(props: EdgeProps) {
  const pathOverride = Array.isArray(props.data?.boxes)
    ? detour(props, props.data.boxes, props.source, props.target)
    : undefined;
  const [path, x, y] =
    pathOverride ??
    (props.data?.square ? getSmoothStepPath(props) : getBezierPath(props));
  const zoom = useViewportStore((s) => s.transform[2]);
  const insert = props.data?.onInsert;
  const status = props.data?.status;
  const caption =
    typeof props.data?.caption === "string" ? props.data.caption : "";
  const width = Math.min(152, Math.max(36, caption.length * 6.6 + 14));
  const room =
    Math.hypot(props.targetX - props.sourceX, props.targetY - props.sourceY) *
    zoom;
  return (
    <>
      <BaseEdge
        className={s.wire}
        path={path}
        markerEnd={props.markerEnd}
        style={props.style}
        interactionWidth={props.interactionWidth}
      />
      {(status === "pending" ||
        status === "running" ||
        status === "succeeded" ||
        status === "failed") && (
        <path
          className={s.signal}
          data-route={status}
          d={path}
          pathLength={100}
          fill="none"
          pointerEvents="none"
        />
      )}
      <path
        d={path}
        data-drop-edge={props.id}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        vectorEffect="non-scaling-stroke"
      />
      {caption && zoom >= 0.65 && room > width + 24 && (
        <g
          className={s.edgeLabel}
          transform={`translate(${x} ${y}) scale(${1 / zoom})`}
          pointerEvents="none"
        >
          <rect x={-width / 2} y={-10} width={width} height={20} rx={6} />
          <text textAnchor="middle" y={4}>
            {caption.length > 20 ? `${caption.slice(0, 19)}…` : caption}
          </text>
        </g>
      )}
      {typeof insert === "function" && (
        <foreignObject
          x={-13}
          y={-13}
          width={26}
          height={26}
          transform={`translate(${x} ${y}) scale(${1 / zoom})`}
          className={s.insert}
        >
          <button
            className="nodrag nopan"
            type="button"
            aria-label="Insert node on connection"
            title="Insert node"
            onKeyDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              const rect = event.currentTarget.getBoundingClientRect();
              insert(props.id, rect.left + rect.width / 2, rect.bottom);
            }}
          >
            <Plus size={15} />
          </button>
        </foreignObject>
      )}
    </>
  );
}
