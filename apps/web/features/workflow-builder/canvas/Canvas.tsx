import { connectionIssue, type PlaygroundResult } from "@workflow/contracts";
import {
  definitions,
  inputPorts,
  isTrigger,
  outputPorts,
  portPosition,
} from "@workflow/node-definitions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  motionPresets,
  TooltipProvider,
  toast,
} from "@workflow/ui";
import {
  Background,
  Handle,
  MarkerType,
  MiniMap,
  type NodeProps,
  Position,
  ReactFlow,
  type ReactFlowProps,
  SelectionMode,
  useNodeConnections,
  useReactFlow,
  useUpdateNodeInternals,
  useViewport,
  useViewportStore,
} from "@xyflow/react";
import {
  Check,
  ChevronDown,
  Focus,
  Maximize,
  Minus,
  Pin,
  Plus,
  TriangleAlert,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import {
  type CSSProperties,
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import s from "../builder.module.css";
import { DebugContext } from "../debugger/Breakpoints";
import type { Tile } from "../model/graph";
import {
  ActionContext,
  type NodeAction,
  NodeActions,
} from "../nodes/NodeActions";
import { Glyph } from "../nodes/NodeGlyph";
import { NodeStatusBadge } from "../nodes/NodeStatusBadge";
import n from "../nodes/node.module.css";
import { captionHeight, faceSize, nodeDesign } from "../nodes/node-design";
import type { NodeStatus, nodeFacts } from "../nodes/node-status";
import { type CanvasValidation, handleIssue } from "../validation/validation";
import { AlignmentGuides } from "./AlignmentControls";
import { AnnotationsLayer, useFitCanvas } from "./AnnotationsLayer";
import { CanvasButton } from "./CanvasButton";
import { useNavigation } from "./CanvasNavigator";
import { NodeChanges, useLayoutTransition } from "./CanvasTransitions";
import { ConnectionPreview } from "./ConnectionPreview";
import { compatibleEndpoints, type OpenEnd } from "./connections";
import { EdgeTools } from "./EdgeTools";
import { ExecutionEdge } from "./ExecutionEdge";
import { outputSummary, routingBoxes } from "./edge-routing";
import { useCanvasZoom } from "./useCanvasZoom";

function InputCount() {
  const inputs = useNodeConnections({ handleType: "target" });
  return (
    <small>
      {inputs.length} {inputs.length === 1 ? "input" : "inputs"}
    </small>
  );
}

export function NodeCaption({
  data,
  detail,
}: {
  data: Tile["data"];
  detail?: string;
}) {
  const { kind, label, config } = data;
  const name = definitions[kind].name;
  const hasField = kind === "math" || kind === "set" || kind === "condition";
  const title = label.trim() || name;
  return (
    <div className={n.caption}>
      <strong>{title}</strong>
      {detail ? (
        <small>{detail}</small>
      ) : (
        <>
          {kind === "wait" && (
            <small>
              {config.mode === "until"
                ? config.until || "Choose time"
                : `${config.amount} ${config.unit}`}
            </small>
          )}
          {hasField && (
            <small>
              {config.valueMode === "expression" && (
                <i title="Expression">ƒx</i>
              )}
              {config.field || "Choose field"}
            </small>
          )}
          {kind === "splitOut" && (
            <small>
              {config.valueMode === "expression" ? "ƒx " : ""}
              {config.value || "Choose array"}
            </small>
          )}
          {inputPorts(kind).some((p) => p.multiple) && <InputCount />}
        </>
      )}
    </div>
  );
}

// Clamp the toolbar in screen coordinates, including at overview zoom.
function placeTools(element: EventTarget, canvas: HTMLDivElement) {
  if (!(element instanceof Element)) return;
  const node = element.closest<HTMLElement>(".react-flow__node");
  if (!node) return;
  const rect = node.getBoundingClientRect();
  const bounds = canvas.getBoundingClientRect();
  const center = rect.left + rect.width / 2;
  const margin = 90;
  const shift =
    Math.min(bounds.right - margin, Math.max(bounds.left + margin, center)) -
    center;
  node.style.setProperty("--tool-shift", `${shift}px`);
  node.toggleAttribute("data-tools-below", rect.top - bounds.top < 70);
}

type PickPort = (
  end: OpenEnd,
  x: number,
  y: number,
  replaceId?: string,
) => void;
const PortContext = createContext<{
  pick?: PickPort;
  origin?: OpenEnd;
  targets?: ReturnType<typeof compatibleEndpoints>;
}>({});
const IssueContext = createContext<ReadonlyMap<string, string[]>>(new Map());
const DetailsContext = createContext<{
  facts: ReturnType<typeof nodeFacts>;
  bypass: ReadonlySet<string>;
  skipped?: string;
  replay?: string;
}>({ facts: new Map(), bypass: new Set() });
const StatusContext = createContext<{
  states: ReadonlyMap<string, NodeStatus>;
  live: boolean;
  reduced: boolean;
}>({ states: new Map(), live: false, reduced: false });

const glyphStates = {
  idle: { scale: 1 },
  selected: { scale: 1.06 },
  hover: { scale: 1.12 },
  dragging: { scale: 0.94 },
};

function TileView({ id, data, selected, dragging }: NodeProps<Tile>) {
  const { origin, pick, targets } = useContext(PortContext);
  const connected = useNodeConnections({ handleType: "source" });
  const allowed = targets?.filter((o) => o.id === id);
  function portProps(side: OpenEnd["side"], port: string) {
    return {
      role: "button",
      tabIndex: 0,
      "data-compatible":
        allowed && origin?.side !== side
          ? allowed.some((o) => o.port === port)
          : undefined,
      onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.stopPropagation();
        event.preventDefault();
        const rect = event.currentTarget.getBoundingClientRect();
        pick?.(
          { nodeId: id, port, side },
          rect.x + (side === "source" ? 160 : -160),
          rect.y,
        );
      },
    };
  }
  const issues = useContext(IssueContext).get(id);
  const { states, live, reduced } = useContext(StatusContext);
  const status = states.get(id);
  const { facts, bypass, skipped, replay } = useContext(DetailsContext);
  const fact = facts.get(id);
  const count =
    fact?.counts.size === 1 ? [...fact.counts.values()][0] : undefined;
  const detail = [
    skipped === id ? "Bypassed in test" : undefined,
    count !== undefined ? `${count} item${count === 1 ? "" : "s"}` : undefined,
    fact?.durationMs !== undefined ? `${fact.durationMs} ms` : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  const debug = useContext(DebugContext);
  const { kind, label } = data;
  const definition = definitions[kind];
  const inputs = inputPorts(kind);
  const outputs = outputPorts(kind, data.config);
  const handles = [...inputs, ...outputs].map((port) => port.id).join(",");
  const refresh = useUpdateNodeInternals();
  useEffect(() => {
    if (handles) refresh(id);
  }, [handles, id, refresh]);
  const overview = useViewportStore((state) => state.transform[2] < 0.6);
  const frame = nodeDesign(kind, Math.max(inputs.length, outputs.length));
  return (
    <div
      className={n.frame}
      style={
        {
          width: frame.width,
          height: frame.height,
          "--caption-width": `${frame.width}px`,
          "--caption-height": `${captionHeight}px`,
        } as CSSProperties
      }
    >
      <motion.div
        initial={false}
        animate={
          reduced
            ? "idle"
            : dragging
              ? "dragging"
              : selected
                ? "selected"
                : "idle"
        }
        whileHover={reduced || dragging || origin ? undefined : "hover"}
        className={n.tile}
        title={[
          label.trim() || definition.name,
          label.trim() && label !== definition.name ? definition.name : null,
          status,
          detail,
          issues?.join(" "),
        ]
          .filter(Boolean)
          .join(" · ")}
        data-dim={!!allowed && !allowed.length && id !== origin?.nodeId}
        data-invalid={!!issues}
        data-status={status}
        data-replay={replay === id}
        data-paused={debug?.paused === id}
        data-kind={kind}
        data-active={selected}
        data-overview={overview}
        style={{
          width: faceSize,
          height: frame.faceHeight,
          borderRadius: frame.borderRadius,
        }}
      >
        {debug && kind !== "wait" && (
          <button
            type="button"
            className={`${n.stop} nodrag nopan`}
            aria-label={`Breakpoint on ${label || id}`}
            aria-pressed={debug.marks.includes(id)}
            title="Toggle breakpoint for the next debug run"
            onClick={(e) => {
              e.stopPropagation();
              debug.toggle(id);
            }}
          />
        )}
        <NodeActions
          id={id}
          label={label.trim() || definition.name}
          manual={isTrigger(kind)}
          canBypass={bypass.has(id)}
        />
        {inputs.map(({ id: port, label: portLabel }, i) => (
          <Handle
            key={`input-${port}`}
            {...portProps("target", port)}
            type="target"
            position={Position.Left}
            id={port}
            title={portLabel}
            aria-label={`${label} ${port === "in" ? "input" : `${portLabel} input`}`}
            style={{ top: `${portPosition(i, inputs.length) * 100}%` }}
          >
            {inputs.length > 1 && (
              <span className={n.portLabel}>{portLabel}</span>
            )}
          </Handle>
        ))}
        {issues && (
          <span className={n.invalid}>
            <TriangleAlert size={14} />
            <span className="sr-only">{issues.join(" ")}</span>
          </span>
        )}
        {status && <NodeStatusBadge key={status} status={status} live={live} />}
        <motion.span variants={glyphStates} transition={motionPresets.feedback}>
          <Glyph kind={kind} />
        </motion.span>
        {debug?.pins?.has(id) && (
          <span className={n.pin} title="Pinned">
            <Pin aria-hidden="true" size={13} />
            <span className="sr-only">Pinned</span>
          </span>
        )}
        <NodeCaption data={data} detail={detail} />
        {!overview &&
          !origin &&
          outputs.map(({ id: port, label: portLabel }, index) =>
            connected.some((conn) => conn.sourceHandle === port) ? null : (
              <button
                key={`add-${port}`}
                type="button"
                className={`${n.quickAdd} nodrag nopan`}
                style={{ top: `${portPosition(index, outputs.length) * 100}%` }}
                aria-label={`Add after ${label} · ${portLabel}`}
                title={`Connect ${portLabel}`}
                onKeyDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  pick?.(
                    { nodeId: id, side: "source", port },
                    rect.right + (130 * rect.width) / 24,
                    rect.y + rect.height / 2,
                  );
                }}
              >
                <Plus size={14} />
              </button>
            ),
          )}
        {outputs.map(({ id: port, label: portLabel, color }, index) => (
          <Handle
            key={port}
            {...portProps("source", port)}
            type="source"
            id={port}
            aria-label={`${label} ${portLabel}`}
            title={portLabel}
            position={Position.Right}
            style={
              {
                top: `${portPosition(index, outputs.length) * 100}%`,
                ...(color ? { "--tone": color } : {}),
              } as CSSProperties
            }
          >
            {outputs.length > 1 &&
              !connected.some((conn) => conn.sourceHandle === port) && (
                <span className={n.portLabel}>{portLabel}</span>
              )}
          </Handle>
        ))}
      </motion.div>
    </div>
  );
}
const edgeTypes = { execution: ExecutionEdge };
const nodeTypes = { workflow: TileView };
export const fitOptions = { padding: "9%" as const, maxZoom: 1.22 };
const minZoom = 0.02;
const maxZoom = 2;
function Zoom({ hasSelection }: { hasSelection: boolean }) {
  const fitCanvas = useFitCanvas();
  const { zoom } = useViewport();
  const flow = useReactFlow();
  return (
    <fieldset className={s.zoom} aria-label="Canvas zoom">
      <CanvasButton
        side="top"
        aria-label="Zoom out"
        disabled={zoom <= minZoom}
        onClick={() => flow.zoomOut()}
      >
        <Minus />
      </CanvasButton>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <CanvasButton
            side="top"
            size="sm"
            className={s.scale}
            hint="Zoom options"
            aria-label={`Zoom options, ${Math.round(zoom * 100)}%`}
          >
            {Math.round(zoom * 100)}% <ChevronDown />
          </CanvasButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="start"
          className="min-w-40"
          aria-label="Zoom options"
        >
          {[25, 50, 75, 100, 150, 200].map((percent) => (
            <DropdownMenuItem
              key={percent}
              onSelect={() => void flow.zoomTo(percent / 100)}
            >
              {percent}%{percent === 100 ? " · Actual size" : ""}
              {Math.round(zoom * 100) === percent && (
                <Check className="ml-auto" />
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={!hasSelection}
            onSelect={() =>
              void flow.fitView({
                ...fitOptions,
                nodes: flow.getNodes().filter((n) => n.selected),
              })
            }
          >
            <Focus />
            Focus selection
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={fitCanvas}>
            <Maximize />
            Fit workflow
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CanvasButton
        side="top"
        aria-label="Zoom in"
        disabled={zoom >= maxZoom}
        onClick={() => flow.zoomIn()}
      >
        <Plus />
      </CanvasButton>
      <CanvasButton side="top" aria-label="Fit workflow" onClick={fitCanvas}>
        <Maximize />
      </CanvasButton>
    </fieldset>
  );
}
export function Canvas({
  layoutFrom,
  finishLayout,
  validation,
  states,
  details,
  routes,
  restored,
  onAction,
  onInsert,
  onLoose,
  onDisconnect,
  result,
  executionLabel,
  nodes = [],
  edges = [],
  ...props
}: ReactFlowProps<Tile> & {
  layoutFrom?: Tile[];
  finishLayout?: () => void;
  validation: CanvasValidation;
  details: React.ContextType<typeof DetailsContext>;
  states: ReadonlyMap<string, NodeStatus>;
  executionLabel?: string;
  restored: boolean;
  routes: ReadonlyMap<string, NodeStatus>;
  onLoose: PickPort;
  onDisconnect: () => void;
  result?: PlaygroundResult;
  onInsert: (id: string, x: number, y: number) => void;
  onAction: (id: string, action: NodeAction) => void;
}) {
  const reduced = !!useReducedMotion();
  const live = !restored && !reduced;
  const fitCanvas = useFitCanvas();
  const portInfo = useMemo(
    () =>
      new Map(
        nodes.map((n) => [
          n.id,
          new Map(
            outputPorts(n.data.kind, n.data.config).map((p) => [p.id, p]),
          ),
        ]),
      ),
    [nodes],
  );
  const nav = useNavigation(nodes, edges, executionLabel);
  const selectedCount = nodes.filter((n) => n.selected).length;
  const [link, setLink] = useState<{
    origin: OpenEnd;
    targets: ReturnType<typeof compatibleEndpoints>;
  }>();
  const presented = useLayoutTransition(nav.visible, layoutFrom, finishLayout);
  const boxes = useMemo(
    () => routingBoxes(presented.filter((n) => !n.hidden)),
    [presented],
  );
  const samples = useMemo(
    () => new Map(result?.attempts.map((a) => [a.nodeKey, a.output])),
    [result],
  );
  const portContext = useMemo(
    () => ({ pick: onLoose, ...link }),
    [onLoose, link],
  );
  const statusContext = useMemo(
    () => ({ states, live, reduced }),
    [states, live, reduced],
  );
  const startPort = link?.origin.side === "source" ? link.origin : undefined;
  const fromOutput = startPort && samples.get(startPort.nodeId);
  const shape =
    startPort && fromOutput && Object.hasOwn(fromOutput, startPort.port)
      ? outputSummary(fromOutput[startPort.port])
      : undefined;
  const selectedEdges = edges.filter((e) => e.selected);
  const first = selectedEdges[0];
  const edgePort = first?.sourceHandle ?? "out";
  const output = first && samples.get(first.source);
  const route = first
    ? `${nodes.find((n) => n.id === first.source)?.data.label} · ${portInfo.get(first.source)?.get(edgePort)?.label ?? edgePort} → ${nodes.find((n) => n.id === first.target)?.data.label}`
    : "";
  const movingEdge = useRef<string | null>(null);
  function connectionGraph() {
    if (!movingEdge.current) return validation.graph;
    return {
      ...validation.graph,
      edges: validation.graph.edges.filter(
        (_, i) => edges[i]?.id !== movingEdge.current,
      ),
    };
  }
  const clickProblem = useRef<string | undefined>(undefined);
  const [follow, setFollow] = useState(false);
  const active = [...states].find(
    ([, state]) => state === "running" || state === "waiting",
  )?.[0];
  const camera = useReactFlow();
  useEffect(() => {
    if (follow && active)
      void camera.fitView({
        nodes: [{ id: active }],
        maxZoom: 1,
        duration: reduced ? 0 : 180,
      });
  }, [active, follow, camera, reduced]);
  const fitOnResize = useEffectEvent(fitCanvas);
  const container = useRef<HTMLDivElement>(null);
  useCanvasZoom(container, minZoom, maxZoom);
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => fitOnResize(), 120);
    });
    observer.observe(el);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);
  return (
    <div
      className={s.canvas}
      ref={container}
      data-compact={nav.compact}
      onFocusCapture={(event) => placeTools(event.target, event.currentTarget)}
      onPointerOver={(event) => placeTools(event.target, event.currentTarget)}
    >
      {link && (
        <div
          role="status"
          className="absolute top-14 left-1/2 -translate-x-1/2 pointer-events-none rounded-md border bg-card text-xs px-2 py-1 z-10"
        >
          {shape ? `Last output · ${shape} · ` : ""}
          {link.targets.length} compatible{" "}
          {link.targets.length === 1 ? "port" : "ports"}
        </div>
      )}
      <EdgeTools
        selected={selectedEdges}
        route={route}
        output={
          output && Object.hasOwn(output, edgePort)
            ? output[edgePort]
            : undefined
        }
        disconnect={onDisconnect}
        pick={onLoose}
      />
      <PortContext.Provider value={portContext}>
        <ActionContext.Provider value={onAction}>
          <IssueContext.Provider value={validation.byNode}>
            <DetailsContext.Provider value={details}>
              <StatusContext.Provider value={statusContext}>
                <ReactFlow<Tile>
                  onlyRenderVisibleElements={(nodes?.length ?? 0) > 24}
                  {...props}
                  proOptions={{ hideAttribution: true }}
                  connectionLineComponent={ConnectionPreview}
                  autoPanOnNodeDrag
                  autoPanOnConnect
                  autoPanOnSelection
                  autoPanSpeed={14}
                  panActivationKeyCode="Space"
                  panOnDrag
                  connectionRadius={28}
                  onConnectStart={(_, params) => {
                    if (!params.nodeId || !params.handleType) return;
                    const origin = {
                      nodeId: params.nodeId,
                      side: params.handleType,
                      port:
                        params.handleId ??
                        (params.handleType === "source" ? "out" : "in"),
                    };
                    setLink({
                      origin,
                      targets: compatibleEndpoints(
                        { name: "", nodes, edges },
                        origin,
                        movingEdge.current ?? undefined,
                      ),
                    });
                  }}
                  reconnectRadius={14}
                  onReconnectStart={(_, edge) => {
                    movingEdge.current = edge.id;
                  }}
                  onReconnectEnd={() => {
                    movingEdge.current = null;
                  }}
                  isValidConnection={({
                    source,
                    target,
                    sourceHandle,
                    targetHandle,
                  }) => {
                    const message = connectionIssue(connectionGraph(), {
                      source,
                      target,
                      sourcePort: sourceHandle ?? "out",
                      ...(targetHandle && targetHandle !== "in"
                        ? { targetPort: targetHandle }
                        : {}),
                    });
                    clickProblem.current = message;
                    return !message;
                  }}
                  onClickConnectStart={() => {
                    clickProblem.current = undefined;
                  }}
                  onClickConnectEnd={() => {
                    if (clickProblem.current) toast.error(clickProblem.current);
                  }}
                  onConnectEnd={(event, connection) => {
                    setLink(undefined);
                    const { fromHandle, toHandle } = connection;
                    if (!fromHandle || connection.isValid) return;
                    if (!toHandle) {
                      if (movingEdge.current) return;
                      const point =
                        "changedTouches" in event
                          ? event.changedTouches[0]
                          : event;
                      if (
                        !point ||
                        !document
                          .elementFromPoint(point.clientX, point.clientY)
                          ?.closest(".react-flow__pane")
                      )
                        return;
                      onLoose(
                        {
                          nodeId: fromHandle.nodeId,
                          side: fromHandle.type,
                          port:
                            fromHandle.id ??
                            (fromHandle.type === "source" ? "out" : "in"),
                        },
                        point.clientX,
                        point.clientY,
                      );
                      return;
                    }
                    const message = handleIssue(
                      connectionGraph(),
                      fromHandle,
                      toHandle,
                    );
                    if (message) toast.error(message);
                  }}
                  selectionMode={SelectionMode.Partial}
                  nodes={presented}
                  edges={edges.map((edge) => {
                    const branch = edge.sourceHandle ?? "out";
                    const source = portInfo.get(edge.source);
                    const port = source?.get(branch);
                    const count = details.facts
                      .get(edge.source)
                      ?.counts.get(branch);
                    const sample = samples.get(edge.source);
                    const summary =
                      sample && Object.hasOwn(sample, branch)
                        ? outputSummary(sample[branch])
                        : undefined;
                    const caption = [
                      source && source.size > 1 ? port?.label : undefined,
                      count !== undefined
                        ? `${count} item${count === 1 ? "" : "s"}`
                        : summary,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    const status = routes.get(edge.id);
                    const muted =
                      status === "skipped" || status === "cancelled";
                    const routeColor =
                      status === "failed"
                        ? "var(--destructive)"
                        : status === "succeeded"
                          ? "var(--success)"
                          : status === "running" || status === "pending"
                            ? "var(--execution-active)"
                            : undefined;
                    const color = validation.invalidEdges.has(edge.id)
                      ? "var(--destructive)"
                      : edge.selected
                        ? "var(--primary)"
                        : (routeColor ??
                          (muted
                            ? "var(--edge)"
                            : (port?.color ?? "var(--edge)")));
                    return {
                      ...edge,
                      type: "execution",
                      hidden:
                        nav.hidden.has(edge.source) ||
                        nav.hidden.has(edge.target),
                      reconnectable: !!edge.selected,
                      data: {
                        boxes,
                        status,
                        restored,
                        caption,
                        onInsert,
                        square: nav.square,
                      },
                      style: {
                        stroke: color,
                        strokeWidth: edge.selected ? 3.5 : routeColor ? 2.8 : 2,
                        strokeDasharray: muted ? "5 6" : undefined,
                        opacity: muted && !edge.selected ? 0.45 : 1,
                      },
                      markerEnd: { type: MarkerType.ArrowClosed, color },
                    };
                  })}
                  edgeTypes={edgeTypes}
                  nodeTypes={nodeTypes}
                  minZoom={minZoom}
                  maxZoom={maxZoom}
                  fitView
                  fitViewOptions={fitOptions}
                  deleteKeyCode={null}
                >
                  <NodeChanges nodes={nav.visible} />
                  <AnnotationsLayer hidden={nav.hidden} />
                  {nav.mini && (
                    <MiniMap
                      position="bottom-right"
                      pannable
                      zoomable
                      ariaLabel="Canvas minimap"
                      style={{ width: 162, height: 96, bottom: 48 }}
                    />
                  )}
                  <Background gap={20} size={1.35} color="var(--canvas-dot)" />
                </ReactFlow>
              </StatusContext.Provider>
            </DetailsContext.Provider>
          </IssueContext.Provider>
        </ActionContext.Provider>
      </PortContext.Provider>
      <AlignmentGuides />
      <TooltipProvider delayDuration={250} disableHoverableContent>
        <div className={s.count}>
          {nav.panel}
          {states.size > 0 && (
            <CanvasButton
              aria-label={follow ? "Following" : "Follow run"}
              hint={
                follow
                  ? "Stop following the active node"
                  : "Keep the active node in view"
              }
              size="sm"
              aria-pressed={follow}
              onClick={() => setFollow(!follow)}
            >
              {follow ? "Following" : "Follow run"}
            </CanvasButton>
          )}
        </div>
        {!nodes.length && (
          <p className={s.blank}>Add a trigger from Nodes to start.</p>
        )}
        <Zoom hasSelection={selectedCount > 0} />
      </TooltipProvider>
    </div>
  );
}
