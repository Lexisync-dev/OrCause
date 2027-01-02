import type {
  DispatchResponse,
  PlaygroundKind,
  PlaygroundVersion,
} from "@workflow/contracts";
import {
  definitions,
  googlePollerFor,
  isConnector,
  isSourceKind,
  isTrigger,
  sourceTriggers,
} from "@workflow/node-definitions";
import {
  Button,
  motionPresets,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  TooltipProvider,
  toast,
  useDefaultLayout,
  useGroupRef,
} from "@workflow/ui";
import { useKeyPress, useReactFlow } from "@xyflow/react";
import {
  ArrowLeft,
  Bug,
  ChevronRight,
  CloudUpload,
  FlaskConical,
  Maximize,
  Minimize,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pencil,
  RotateCcw,
  Save,
  Settings2,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import {
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { Commands } from "../../components/layout/Commands";
import { ThemeToggle } from "../../components/layout/ThemeToggle";
import { apiMessage } from "../../lib/query/client";
import { useCredentials, useHttpTargets } from "../../lib/query/resources";
import { usePreferences } from "../../lib/stores/preferences";
import type { Source } from "./Builder";
import s from "./builder.module.css";
import { useFitCanvas } from "./canvas/AnnotationsLayer";
import { Canvas } from "./canvas/Canvas";
import type { MenuSubject, MenuTarget } from "./canvas/CanvasMenu";
import { availablePosition, palettePlacement } from "./canvas/palette-drop";
import { Breakpoints, DebugContext } from "./debugger/Breakpoints";
import { Results } from "./execution-panel/Results";
import { type Replay, replayFrame } from "./execution-panel/replay";
import { testSnapshot } from "./expressions/expression-preview";
import { useDraftRecovery } from "./hooks/useDraftRecovery";
import { useEditorMutations } from "./hooks/useEditorMutations";
import { usePanel } from "./hooks/usePanel";
import { useRun } from "./hooks/useRun";
import { NodeEditor } from "./inspector/NodeEditor";
import { Inspector } from "./inspector/Nodes";
import {
  cleanDraft,
  draftKey,
  selectedGroup,
  serialize,
  type Tile,
  tile,
  toDraft,
} from "./model/graph";
import { catalog } from "./nodes/node-catalog";
import { edgeStatuses, nodeFacts, nodeStatuses } from "./nodes/node-status";
import { Palette } from "./nodes/Palette";
import { bypassCandidate, withoutTransform } from "./nodes/test-bypass";
import { BuilderStoreContext, useBuilderStore } from "./stores/useBuilderStore";
import { EditorControls } from "./toolbar/EditorControls";
import { PublishReview } from "./toolbar/PublishReview";
import { RunButton } from "./toolbar/RunButton";
import { WorkflowAction } from "./toolbar/WorkflowAction";
import { WorkflowMenu } from "./toolbar/WorkflowMenu";
import { diagnostics } from "./validation/diagnostics";
import { GraphValidation } from "./validation/GraphValidation";
import { validateCanvas } from "./validation/validation";

const multiSelectionKeys = ["Control", "Meta"];

export function Editor({
  targetNode,
  starter,
  compact,
  saved,
  failed,
}: { compact: boolean; failed: boolean } & Source) {
  const reduced = useReducedMotion();
  const store = useContext(BuilderStoreContext);
  const bypass = useKeyPress("Alt", { preventDefault: false });
  const host = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [review, setReview] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  function showMenu(
    event: Pick<MouseEvent, "preventDefault" | "clientX" | "clientY">,
    target: MenuSubject,
  ) {
    event.preventDefault();
    setMenu({ ...target, x: event.clientX, y: event.clientY });
  }
  const [recoveryFailed, setRecoveryFailed] = useState(failed);
  const annotations = useBuilderStore((s) => s.annotations);
  const name = useBuilderStore((s) => s.name);
  const nodes = useBuilderStore((s) => s.nodes);
  const edges = useBuilderStore((s) => s.edges);
  const snapping = useBuilderStore((s) => s.snapping);
  const selected = useBuilderStore((s) => s.selected);
  const sheet = useBuilderStore((s) => s.sheet);
  const savedNodes = useBuilderStore((s) => s.savedNodes);
  const dirty = useBuilderStore((s) => s.dirty);
  const matchesCanvas = useBuilderStore((s) => s.matchesCanvas);
  const {
    select,
    setGuides,
    duplicate,
    finishEdit,
    setSheet,
    setView,
    rename,
    beginAutosave,
    markSaved,
    showExecution,
    setPreview,
    addNode,
    insertOnEdge,
    updateSelected,
    removeSelected,
    connect,
    reconnect,
    onNodesChange,
    onEdgesChange,
  } = useBuilderStore((s) => s.actions);
  const group = selectedGroup({ nodes, edges });
  const current = nodes.find((n) => n.id === selected);
  const [inspectorView, setInspectorView] = useState<{
    nodeId: string;
    tab: string;
  }>();
  if (inspectorView && inspectorView.nodeId !== selected)
    setInspectorView(undefined);
  const [pending, setPending] = useState<
    "save" | "publish" | "run" | "test" | "dispatch" | "cancel" | null
  >(null);
  const { save, publish, execute, pausedRun, cancel, preview, deliver } =
    useEditorMutations();
  const [commands, showCommands] = useState(false);
  const [debugging, debug] = useState(false);
  const [marks, mark] = useState<string[]>([]);
  const pins = useBuilderStore((s) => s.preview.pinned?.ports);
  const busy = pending !== null;
  const [version, setVersion] = useState<PlaygroundVersion | undefined>(saved);
  const recovery = useDraftRecovery(starter ?? "local", version);
  const run = useRun(saved?.runId);
  const [replay, setReplay] = useState<Replay>();
  const canvasResult =
    matchesCanvas && !run.error && pending !== "run" && pending !== "test"
      ? replayFrame(run.result, replay)
      : undefined;
  const [bypassed, setBypassed] = useState<{
    id: string;
    result: typeof canvasResult;
  }>();
  const replaying =
    replay && canvasResult && replay.result === run.result ? replay : undefined;
  const states = nodeStatuses(nodes, edges, canvasResult);
  const [historyRevision, refreshHistory] = useState(0);
  const palette = usePanel("left"),
    inspector = usePanel("right"),
    results = usePanel("bottom");
  const horizontal = useGroupRef(),
    vertical = useGroupRef();
  const [focusMode, focus] = useState(false);
  const [fullScreen, full] = useState(false);
  useEffect(() => {
    const sync = () => full(!!document.fullscreenElement);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (!focusMode) return;
    const onEscape = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !expanded &&
        !menu &&
        !sheet &&
        !document.querySelector(
          '[role="dialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper]',
        ) &&
        !(
          e.target instanceof Element &&
          e.target.closest("input,textarea,[contenteditable=true]")
        )
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        focus(false);
      }
    };
    window.addEventListener("keydown", onEscape, true);
    return () => window.removeEventListener("keydown", onEscape, true);
  }, [focusMode, expanded, menu, sheet]);
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast.error("Fullscreen is unavailable in this browser.");
    }
  }
  function resetLayout() {
    focus(false);
    horizontal.current?.setLayout({
      palette: 20,
      workspace: 55,
      inspector: 25,
    });
    vertical.current?.setLayout({ canvas: 72, results: 28 });
  }
  const columns = useDefaultLayout({ id: "builder-columns-v1" });
  const rows = useDefaultLayout({ id: "builder-rows-v1" });
  const flow = useReactFlow<Tile>();
  const fitCanvas = useFitCanvas();
  const [layoutFrom, setLayoutFrom] = useState<Tile[]>();
  const finishLayout = useCallback(() => {
    setLayoutFrom(undefined);
  }, []);
  const layoutPending = useRef(false);
  useEffect(() => {
    if (layoutFrom || !layoutPending.current) return;
    layoutPending.current = false;
    const frame = requestAnimationFrame(() => refit());
    return () => cancelAnimationFrame(frame);
  }, [layoutFrom]);
  function clearInactiveRun() {
    if (!run.active && (run.runId || run.result || run.error)) run.track(null);
  }
  function choose(id: string) {
    select(id);
    openInspector();
  }
  function openInspector() {
    focus(false);
    if (compact) setSheet("inspector");
    else inspector.expand();
  }
  function add(kind: PlaygroundKind, at?: Tile["position"]) {
    const trigger = nodes.find((n) => isTrigger(n.data.kind));
    if (isTrigger(kind) && trigger) {
      choose(trigger.id);
      if (kind !== trigger.data.kind)
        toast.info(
          "Change the trigger type in the inspector to keep your connections.",
        );
      else toast.info("A workflow has one trigger.");
      return;
    }
    if (nodes.length >= 40) {
      toast.error("This workflow already has 40 nodes.");
      return;
    }
    const id = crypto.randomUUID();
    const anchor = current ?? nodes.at(-1);
    const { x, y } = availablePosition(
      nodes,
      at ?? {
        x: anchor ? anchor.position.x + 254 : 0,
        y: anchor?.position.y ?? 0,
      },
      kind,
    );
    addNode(tile(kind, id, x, y));
    openInspector();
    clearInactiveRun();
    if (!at) requestAnimationFrame(fitCanvas);
  }
  function localSave() {
    if (
      recoveryFailed &&
      !window.confirm(
        "The saved browser draft could not be opened. Overwrite it?",
      )
    )
      return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify(cleanDraft({ name, nodes, edges, annotations })),
      );
      setRecoveryFailed(false);
      if (!version) markSaved(name);
      toast.success("Draft saved in this browser");
    } catch {
      toast.error("Browser storage unavailable. Draft not saved.");
    }
  }
  const validation = useMemo(
    () => validateCanvas(nodes, edges),
    [nodes, edges],
  );
  const github = nodes.some((n) => n.data.kind === "github");
  const databaseAction = nodes.some(
    (n) =>
      isConnector(n.data.kind) ||
      n.data.kind === "redis" ||
      n.data.kind === "mongodb" ||
      n.data.kind === "mysql" ||
      n.data.kind === "postgres",
  );
  const sheets = nodes.some((n) => n.data.kind === "googleSheets");
  const drive = nodes.some((n) => n.data.kind === "googleDrive");
  const google =
    drive || sheets || nodes.some((n) => n.data.kind === "gmailSend");
  const slack = nodes.some((n) => n.data.kind === "slackSend");
  const http = nodes.some((n) => n.data.kind === "httpRequest");
  const waitsForWebhook = nodes.some((n) => n.data.kind === "waitForWebhook");
  const vault = useCredentials({
    enabled:
      databaseAction ||
      google ||
      github ||
      slack ||
      http ||
      waitsForWebhook ||
      nodes.some(
        (n) =>
          n.data.kind === "webhook" ||
          googlePollerFor(n.data.kind) ||
          n.data.kind === "notionTrigger" ||
          n.data.kind === "slackTrigger" ||
          n.data.kind === "redisTrigger" ||
          n.data.kind === "rabbitmqTrigger" ||
          n.data.kind === "kafkaTrigger" ||
          n.data.kind === "telegramTrigger" ||
          n.data.kind === "s3Trigger" ||
          n.data.kind === "mongodbTrigger" ||
          n.data.kind === "mysqlTrigger" ||
          n.data.kind === "postgresTrigger" ||
          n.data.kind === "githubTrigger",
      ),
  });
  const targets = useHttpTargets({
    enabled: http,
  });
  const warnings = useMemo(
    () => diagnostics(validation.graph, vault.data, targets.data?.targets),
    [validation, vault.data, targets.data],
  );

  const delay = usePreferences((s) => s.delay);
  const [automatic, enableAutomatic] = useState(
    () => !!saved && usePreferences.getState().automatic,
  );
  const [paused, pause] = useState(false);
  const [writing, write] = useState(false);
  const writingRef = useRef(false);
  const savedCurrent = !!version && !dirty && !writing;
  const canSave =
    !writing && !savedCurrent && !!name.trim() && validation.canSave;
  const webhook = nodes.find(
    (n) =>
      n.data.kind === "webhook" ||
      googlePollerFor(n.data.kind) ||
      n.data.kind === "notionTrigger" ||
      n.data.kind === "slackTrigger" ||
      n.data.kind === "redisTrigger" ||
      n.data.kind === "rabbitmqTrigger" ||
      n.data.kind === "kafkaTrigger" ||
      n.data.kind === "telegramTrigger" ||
      n.data.kind === "s3Trigger" ||
      n.data.kind === "mongodbTrigger" ||
      n.data.kind === "mysqlTrigger" ||
      n.data.kind === "postgresTrigger" ||
      n.data.kind === "githubTrigger",
  );
  const failure = nodes.find((n) => n.data.kind === "errorTrigger");
  const settingsTrigger = failure ?? webhook;
  const canOpenDebugger = !settingsTrigger && !run.active && !busy && !writing;
  const canRun =
    !webhook &&
    !failure &&
    validation.valid &&
    savedCurrent &&
    version.published &&
    !run.active;
  const callsWorkflow = nodes.some((node) => node.data.kind === "subWorkflow");
  const needsApproval = nodes.some((n) => n.data.kind === "humanApproval");
  const requiresRun =
    !!webhook ||
    databaseAction ||
    google ||
    github ||
    slack ||
    http ||
    callsWorkflow ||
    waitsForWebhook ||
    needsApproval;
  const bypasses = useMemo(() => {
    const eligible = new Set<string>();
    if (validation.valid && !requiresRun)
      for (const { id } of nodes)
        if (bypassCandidate(validation.graph, id)) eligible.add(id);
    return eligible;
  }, [validation, nodes, requiresRun]);
  const leaving = useRef(false);
  const automaticSave = useEffectEvent(
    async (draft: Parameters<typeof toDraft>[0]) => {
      if (
        !automatic ||
        !version ||
        !dirty ||
        !canSave ||
        busy ||
        run.active ||
        writingRef.current ||
        !store
      )
        return;
      const state = store.getState();
      if (
        !state.dirty ||
        state.nodes !== draft.nodes ||
        state.edges !== draft.edges ||
        state.name !== draft.name ||
        state.annotations !== draft.annotations
      )
        return;
      writingRef.current = true;
      write(true);
      const acknowledge = beginAutosave();
      try {
        const response = await save.mutateAsync([
          toDraft(state),
          { id: version.id, revision: version.revision },
        ]);
        recovery.clear();
        setVersion(response);
        acknowledge(response.name);
      } catch (error) {
        enableAutomatic(false);
        pause(true);
        toast.error(apiMessage(error, "Autosave could not be confirmed."), {
          description:
            "Your edits are still here. Use Save as new draft in the workflow menu to keep a separate copy.",
          duration: 10000,
        });
      } finally {
        writingRef.current = false;
        write(false);
      }
    },
  );
  useEffect(() => {
    if (
      !automatic ||
      !version ||
      !canSave ||
      !dirty ||
      busy ||
      run.active ||
      writing
    )
      return;
    const timer = window.setTimeout(
      () => void automaticSave({ name, nodes, edges, annotations }),
      delay,
    );
    return () => clearTimeout(timer);
  }, [
    automatic,
    delay,
    version,
    canSave,
    dirty,
    busy,
    run.active,
    writing,
    name,
    nodes,
    edges,
    annotations,
  ]);
  useEffect(() => {
    if (!writing && !dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (leaving.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [writing, dirty]);
  function mayLeave() {
    if (busy || writingRef.current) return false;
    if (!dirty) return true;
    if (!window.confirm("Discard unsaved changes?")) return false;
    leaving.current = true;
    window.setTimeout(() => {
      leaving.current = false;
    }, 500);
    recovery.clear();
    return true;
  }
  async function perform(
    action: NonNullable<typeof pending>,
    breakpoints?: string[],
    copy = false,
    policy?: { field?: string; equals?: string; onFailure?: boolean },
    bypassId?: string,
  ) {
    if (busy || writingRef.current || (action === "test" && requiresRun))
      return;
    if (
      (action === "test" || action === "publish" || action === "run") &&
      !validation.valid
    )
      return;
    if (
      action === "run" &&
      (databaseAction || google || github || slack || http || callsWorkflow) &&
      !window.confirm(
        databaseAction
          ? "This run can read or change real database records and perform other external actions. Continue?"
          : google
            ? drive
              ? "This workflow can read or change Google Drive files and perform other actions. Continue?"
              : sheets
                ? "This run accesses Google Sheets. Writes change real spreadsheets. Other connected actions may also run. Continue?"
                : "This run can send real Gmail messages and perform other external actions. Continue?"
            : callsWorkflow
              ? "This run starts published sub-workflows that may change GitHub, post to Slack or make other HTTP requests. Continue?"
              : github
                ? "This run accesses GitHub. Write operations create real issues, pull requests or comments. Continue?"
                : slack
                  ? "This run can post real Slack messages and make external requests. Test fixtures and pins are ignored. Continue?"
                  : "This worker run can send real HTTP requests. Test fixtures and pins are ignored. Continue?",
      )
    )
      return;
    setPending(action);
    try {
      if (action === "save" || action === "publish") {
        let response: PlaygroundVersion;
        if (action === "publish") {
          if (!savedCurrent || version.published) return;
          response = await publish.mutateAsync([version.id, version.revision]);
        } else {
          if (!canSave) return;
          response = await save.mutateAsync([
            toDraft({ name, nodes, edges, annotations }),
            copy
              ? undefined
              : version && { id: version.id, revision: version.revision },
          ]);
        }
        recovery.clear();
        setVersion(response);
        markSaved(response.name);
        pause(false);
        if (copy) {
          enableAutomatic(false);
          run.track(null);
          refreshHistory((n) => n + 1);
        }
        window.history.replaceState(
          null,
          "",
          `/builder?workflow=${response.id}`,
        );
        toast.success(
          `${response.published ? "Published" : "Saved draft"} · v${response.versionNo}`,
        );
        return;
      }
      setView("results");
      focus(false);
      results.expand();
      if (action === "cancel") {
        if (!version || !run.activeRunId) return;
        try {
          await cancel.mutateAsync([version.id, run.activeRunId]);
          toast.success("Run cancelled");
        } finally {
          // The worker may have completed first. Reconcile with persisted state.
          run.refresh();
          refreshHistory((n) => n + 1);
        }
        return;
      }
      if (action === "test") {
        const graph = bypassId
          ? withoutTransform(validation.graph, bypassId)
          : serialize({ name, nodes, edges });
        if (!graph) {
          toast.error(
            "This node is required by another step. Test the full workflow instead.",
          );
          return;
        }
        showExecution();
        run.track(null);
        const result = await preview.mutateAsync([graph]);
        run.setResult(result);
        setBypassed(bypassId ? { id: bypassId, result } : undefined);
        if (bypassId) return;
        setPreview({ source: "test", test: testSnapshot(graph, result) });
        return;
      }
      let response: DispatchResponse;
      if (action === "dispatch") {
        if (!run.runId) return;
        response = await deliver.mutateAsync([run.runId]);
      } else {
        if (!canRun) return;
        response = breakpoints
          ? await pausedRun.mutateAsync([
              version.versionId,
              breakpoints,
              policy,
            ])
          : await execute.mutateAsync([version.versionId]);
      }
      if (action === "run") showExecution();
      run.track(response.runId, !response.dispatched);
      refreshHistory((n) => n + 1);
    } catch (error) {
      if (action === "test")
        run.setError(apiMessage(error, "Could not test the workflow."));
      else
        toast.error(
          apiMessage(
            error,
            "Could not confirm the request. Reopen the workflow to check its status.",
          ),
        );
    } finally {
      setPending(null);
    }
  }
  const paletteSearch = useRef<HTMLInputElement>(null);
  const left = (
    <Palette
      search={paletteSearch}
      drag={{
        host,
        graph: { nodes, edges },
        setDragging,
        setGuides,
        placement: (kind, point, alt) =>
          palettePlacement(
            nodes,
            kind,
            flow.screenToFlowPosition(point),
            snapping && !alt ? flow.getZoom() : 0,
          ),
        drop: (kind, point, plan) => {
          if (plan.type === "canvas") {
            add(kind, point);
            return;
          }
          if (plan.type === "choose") {
            setSheet(null);
            setMenu({ type: "edge", id: plan.edgeId, kind, ...point });
            return;
          }
          if (!insertOnEdge(plan.edgeId, kind, plan.port)) {
            toast.error(
              "Could not split this connection. Check the graph structure.",
            );
            return;
          }
          openInspector();
          clearInactiveRun();
          requestAnimationFrame(fitCanvas);
        },
      }}
      add={add}
      close={() => (compact ? setSheet(null) : palette.collapse())}
    />
  );
  function expandNode(id: string) {
    select(id);
    setSheet(null);
    setExpanded(true);
  }
  const openTarget = useEffectEvent((id: string) => {
    if (nodes.some((n) => n.id === id)) expandNode(id);
    else toast.warning("The linked node is no longer in this draft.");
  });
  useEffect(() => {
    if (targetNode) openTarget(targetNode);
  }, [targetNode]);
  function toggleBreakpoint(id: string) {
    mark((old) =>
      old.includes(id) ? old.filter((key) => key !== id) : [...old, id],
    );
  }
  const right = (
    <Inspector
      baseline={savedNodes.find((n) => n.id === selected)?.data}
      tab={
        expanded && inspectorView?.tab === "links"
          ? "parameters"
          : inspectorView?.tab
      }
      setTab={(tab) => setInspectorView({ nodeId: selected, tab })}
      navigate={expanded ? undefined : select}
      breakpoint={
        current && current.data.kind !== "wait" && !settingsTrigger
          ? {
              checked: marks.includes(current.id),
              toggle: () => toggleBreakpoint(current.id),
            }
          : undefined
      }
      graph={{ nodes, edges }}
      version={version}
      savedCurrent={savedCurrent}
      onUseSample={(sample) => {
        setPreview({ source: "sample", sample });
        toast.success("Webhook sample ready for expression previews.");
      }}
      node={current}
      expand={current && !expanded ? () => expandNode(current.id) : undefined}
      selection={{
        count: group.nodes.length,
        connections: group.edges.length,
        hasTrigger: group.nodes.some((n) => isTrigger(n.data.kind)),
      }}
      issues={validation.byNode.get(selected)}
      close={() =>
        expanded
          ? setExpanded(false)
          : compact
            ? setSheet(null)
            : inspector.collapse()
      }
      update={(data) => {
        updateSelected(data);
        clearInactiveRun();
      }}
      remove={() => {
        setExpanded(false);
        removeSelected();
        clearInactiveRun();
      }}
    />
  );
  const center = (
    <ResizablePanelGroup
      groupRef={vertical}
      id="builder-rows"
      orientation="vertical"
      defaultLayout={rows.defaultLayout}
      onLayoutChanged={rows.onLayoutChanged}
    >
      <ResizablePanel id="canvas" minSize="40%">
        <div
          data-canvas-host=""
          ref={host}
          inert={busy}
          className={s.canvasHost}
          data-dragging={dragging}
        >
          <EditorControls
            menu={menu}
            closeMenu={() => setMenu(null)}
            add={add}
            inspect={openInspector}
            disabled={busy || !!sheet || dragging || expanded}
            canSave={canSave}
            save={() => void perform("save")}
            afterEdit={(fit, previous) => {
              if (!store?.getState().matchesCanvas) clearInactiveRun();
              if (previous) {
                layoutPending.current = true;
                setLayoutFrom(previous);
              } else if (fit) requestAnimationFrame(fitCanvas);
            }}
          />
          <GraphValidation
            warnings={warnings}
            validation={validation}
            nodes={nodes}
            focus={(node) => {
              choose(node.id);
              void flow.fitView({ nodes: [node], minZoom: 0.85, maxZoom: 1.1 });
            }}
          />
          <DebugContext.Provider
            value={{
              marks,
              pins,
              paused: canvasResult?.wait?.breakpoint
                ? canvasResult.wait.nodeKey
                : undefined,
              toggle: toggleBreakpoint,
            }}
          >
            <Canvas
              validation={validation}
              layoutFrom={layoutFrom}
              finishLayout={finishLayout}
              states={states}
              result={canvasResult}
              onDisconnect={() => {
                store?.getState().actions.disconnectSelected();
                clearInactiveRun();
              }}
              details={{
                facts: nodeFacts(canvasResult),
                replay: replaying?.result.attempts[replaying.index]?.nodeKey,
                bypass:
                  busy || writing || run.active ? new Set<string>() : bypasses,
                skipped:
                  canvasResult && bypassed?.result === canvasResult
                    ? bypassed.id
                    : undefined,
              }}
              routes={edgeStatuses(edges, states, canvasResult)}
              restored={
                !replaying &&
                !!saved?.runId &&
                run.runId === saved.runId &&
                !run.active
              }
              onAction={(id, action) => {
                const node = nodes.find((n) => n.id === id);
                if (!node) return;
                if (action === "replace")
                  setMenu({ type: "replace", x: 0, y: 0, id });
                else if (action === "bypass")
                  void perform("test", undefined, false, undefined, id);
                else if (action === "edit") expandNode(id);
                else if (action === "duplicate") {
                  if (!duplicate(id))
                    return toast.error("This builder supports up to 40 nodes.");
                  clearInactiveRun();
                  requestAnimationFrame(fitCanvas);
                } else if (action === "focus") {
                  select(id);
                  void flow.fitView({
                    nodes: [node],
                    minZoom: 1,
                    maxZoom: 1.22,
                  });
                } else {
                  select(id);
                  removeSelected();
                  clearInactiveRun();
                }
              }}
              executionLabel={
                replaying
                  ? `Replay · step ${replaying.index + 1}`
                  : canvasResult
                    ? `${run.runId ? `Run ${run.runId.slice(0, 8)}` : "Preview"} · ${canvasResult.status}`
                    : undefined
              }
              nodes={nodes}
              multiSelectionKeyCode={multiSelectionKeys}
              selectionKeyCode="Shift"
              edges={edges}
              onNodesChange={(changes) => {
                if (changes.getByType("remove").length) clearInactiveRun();
                onNodesChange(changes, bypass ? 0 : flow.getZoom());
              }}
              onEdgesChange={(changes) => {
                if (changes.getByType("remove").length) clearInactiveRun();
                onEdgesChange(changes);
              }}
              onNodeContextMenu={(event, node) => {
                if (!node.selected) select(node.id);
                showMenu(event, { type: "nodes" });
              }}
              onSelectionContextMenu={(event) =>
                showMenu(event, { type: "nodes" })
              }
              onPaneContextMenu={(event) => showMenu(event, { type: "canvas" })}
              onEdgeContextMenu={(event, edge) =>
                showMenu(event, { type: "edge", id: edge.id })
              }
              onInsert={(id, x, y) => setMenu({ type: "edge", id, x, y })}
              zoomOnDoubleClick={false}
              onNodeDoubleClick={(_, node) => expandNode(node.id)}
              onNodeClick={(event, n) => {
                if (event.metaKey || event.ctrlKey) return;
                // A drawer on the first tap intercepts the second click.
                if (compact) expandNode(n.id);
                else if (focusMode) select(n.id);
                else choose(n.id);
              }}
              onPaneClick={() => select("")}
              onEdgeClick={(event) => {
                if (!event.metaKey && !event.ctrlKey) select("");
              }}
              onLoose={(end, x, y, replaceId) =>
                setMenu({ type: "extend", end, x, y, replaceId })
              }
              onReconnect={(edge, connection) => {
                if (reconnect(edge.id, connection)) clearInactiveRun();
              }}
              onConnect={({ source, target, sourceHandle, targetHandle }) => {
                if (
                  connect(
                    source,
                    target,
                    sourceHandle ?? "out",
                    targetHandle ?? "in",
                  )
                )
                  clearInactiveRun();
              }}
            />
          </DebugContext.Provider>
        </div>
      </ResizablePanel>
      <ResizableHandle aria-label="Resize execution results" />
      <ResizablePanel
        id="results"
        {...results.props}
        minSize="18%"
        defaultSize="28%"
        maxSize="60%"
      >
        <motion.div {...results.content}>
          <Results
            key={historyRevision}
            workflowId={version?.id}
            panelOpen={results.open && !focusMode}
            onFrame={setReplay}
            connected={!!canvasResult}
            onHistoryDispatch={(id, versionNo, uncertain) => {
              if (
                !savedCurrent ||
                version.versionNo !== versionNo ||
                run.active ||
                busy
              )
                return;
              showExecution();
              run.track(id, uncertain);
            }}
            onFirstHistoryOpen={() => {
              const panel = results.props.panelRef.current;
              if (panel && panel.getSize().asPercentage < 42)
                panel.resize("50%");
            }}
            result={run.result}
            error={run.error}
            busy={
              pending === "test" || pending === "run" || pending === "dispatch"
            }
            runId={run.runId}
            retry={run.uncertain ? () => perform("dispatch") : undefined}
            refresh={run.refresh}
            close={results.collapse}
          />
        </motion.div>
      </ResizablePanel>
    </ResizablePanelGroup>
  );

  const panelControls = (
    <fieldset className={s.controls} aria-label="Builder panels">
      {[
        {
          label: "Nodes",
          Icon: PanelLeft,
          pressed: compact ? sheet === "nodes" : palette.open,
          action: compact ? () => setSheet("nodes") : palette.toggle,
        },
        {
          label: "Execution results",
          Icon: PanelBottom,
          pressed: results.open,
          action: results.toggle,
        },
        {
          label: "Inspector",
          Icon: PanelRight,
          pressed: compact ? sheet === "inspector" : inspector.open,
          action: compact ? () => setSheet("inspector") : inspector.toggle,
        },
      ].map(({ label, Icon, pressed, action }) => (
        <Button
          key={label}
          size="icon-sm"
          variant={!focusMode && pressed ? "secondary" : "ghost"}
          aria-pressed={!focusMode && pressed}
          title={label}
          aria-label={label}
          onClick={() => {
            focus(false);
            if (!focusMode || !pressed) action();
          }}
        >
          <Icon className="size-[18px]" />
        </Button>
      ))}
      {!compact && (
        <>
          <Button
            variant="ghost"
            size="icon-sm"
            title="Reset panel layout"
            aria-label="Reset panel layout"
            onClick={resetLayout}
          >
            <RotateCcw />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="Fullscreen"
            aria-label="Fullscreen"
            aria-pressed={fullScreen}
            onClick={fullscreen}
          >
            {fullScreen ? <Minimize /> : <Maximize />}
          </Button>
        </>
      )}
    </fieldset>
  );
  const refit = useEffectEvent(() => fitCanvas());
  const layoutKey = `${focusMode}-${fullScreen}`;
  const lastLayout = useRef(layoutKey);
  useEffect(() => {
    if (lastLayout.current === layoutKey) return;
    const frame = requestAnimationFrame(() => {
      lastLayout.current = layoutKey;
      refit();
    });
    return () => cancelAnimationFrame(frame);
  }, [layoutKey]);
  return (
    <motion.main
      initial={reduced ? false : { opacity: 0.78 }}
      animate={{ opacity: 1 }}
      transition={motionPresets.enter}
      data-focus={focusMode}
      className={s.builder}
      onBlurCapture={finishEdit}
    >
      <header className={s.toolbar}>
        <Button variant="ghost" size="icon" asChild>
          <Link
            href="/"
            aria-label="Back home"
            onClick={(e) => {
              if (!mayLeave()) e.preventDefault();
            }}
          >
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        {debugging && (
          <Breakpoints
            initial={marks}
            close={() => debug(false)}
            canRun={canRun && canOpenDebugger}
            apply={(ids) => {
              mark(ids);
              debug(false);
            }}
            start={(ids, policy) => {
              debug(false);
              mark(ids);
              void perform("run", ids, false, policy);
            }}
          />
        )}
        <Commands
          builder={{ open: commands, toggle: showCommands }}
          disabled={
            busy || writing || expanded || !!sheet || dragging || !!menu
          }
          leave={mayLeave}
          groups={
            commands
              ? [
                  {
                    title: "Builder",
                    items: [
                      {
                        id: "focus",
                        label: focusMode ? "Exit canvas focus" : "Focus canvas",
                        run: () => focus(!focusMode),
                      },
                      {
                        id: "resetLayout",
                        label: "Reset panel layout",
                        run: resetLayout,
                      },
                      {
                        id: "fullscreen",
                        label: fullScreen
                          ? "Exit fullscreen"
                          : "Enter fullscreen",
                        run: () => void fullscreen(),
                      },
                      ...(canSave
                        ? [
                            {
                              id: "save",
                              label: "Save workflow",
                              run: () => void perform("save"),
                            },
                          ]
                        : []),
                      ...(canOpenDebugger
                        ? [
                            {
                              id: "debug",
                              label: "Debug workflow with breakpoints",
                              run: () => debug(true),
                            },
                          ]
                        : []),
                      ...(
                        [
                          "results",
                          "history",
                          "logs",
                          "traces",
                          "metrics",
                        ] as const
                      ).map((view) => ({
                        id: view,
                        label: `Show ${view}`,
                        run: () => {
                          setView(view);
                          focus(false);
                          results.expand();
                        },
                      })),
                      ...(version
                        ? [
                            {
                              id: "versions",
                              label: "Version history",
                              run: () => {
                                if (mayLeave())
                                  window.location.assign(
                                    `/versions?workflow=${version.id}`,
                                  );
                              },
                            },
                          ]
                        : []),
                    ],
                  },
                  {
                    title: "Find node",
                    items: nodes.map((node) => ({
                      id: node.id,
                      label: node.data.label || node.id,
                      hint: definitions[node.data.kind].name,
                      run: () => {
                        choose(node.id);
                        void flow.fitView({
                          nodes: [node],
                          minZoom: 0.85,
                          maxZoom: 1.1,
                        });
                      },
                    })),
                  },
                  {
                    title: "Add node",
                    items: catalog.flatMap((group) =>
                      group.kinds.map((kind) => ({
                        id: kind,
                        label: definitions[kind].name,
                        hint: group.title,
                        run: () => add(kind),
                      })),
                    ),
                  },
                ]
              : []
          }
        />
        <WorkflowMenu
          commands={() => showCommands(true)}
          autosave={
            version
              ? {
                  enabled: automatic,
                  toggle: (on) => {
                    pause(false);
                    enableAutomatic(on);
                  },
                  canCopy: canSave && !run.active,
                  copy: () => void perform("save", undefined, true),
                }
              : undefined
          }
          debug={canOpenDebugger ? () => debug(true) : undefined}
          disabled={busy || writing}
          recovery={recovery}
          localSave={localSave}
          open={(id) => {
            if (mayLeave())
              window.location.assign(
                id ? `/builder?workflow=${encodeURIComponent(id)}` : "/builder",
              );
          }}
        />
        <div className={s.identity}>
          <span className={s.crumb}>
            <Link
              href="/"
              onClick={(e) => {
                if (!mayLeave()) e.preventDefault();
              }}
            >
              Workflows
            </Link>
            <ChevronRight size={14} />
          </span>
          <label className={s.title}>
            <input
              aria-label="Workflow name"
              disabled={busy}
              value={name}
              maxLength={120}
              placeholder="Untitled workflow"
              onChange={(e) => {
                rename(e.target.value);
                clearInactiveRun();
              }}
            />
            <Pencil size={14} />
          </label>
          <span
            className={s.draft}
            data-dirty={dirty}
            data-published={savedCurrent && version.published}
            aria-live="polite"
          >
            {writing
              ? "Saving…"
              : paused && dirty
                ? "Autosave paused"
                : dirty
                  ? automatic
                    ? "Pending autosave"
                    : "Unsaved changes"
                  : version
                    ? `v${version.versionNo} · ${version.published ? "Published" : "Draft"}`
                    : recoveryFailed
                      ? "Recovery failed"
                      : "Local draft"}
          </span>
        </div>
        {panelControls}
        <ThemeToggle />
        <div className={s.actions}>
          <TooltipProvider delayDuration={250} disableHoverableContent>
            <WorkflowAction
              icon={FlaskConical}
              variant="ghost"
              label="Test workflow"
              pending={pending === "test"}
              hint={
                pending === "test"
                  ? "Testing workflow…"
                  : requiresRun
                    ? webhook
                      ? isSourceKind(webhook.data.kind)
                        ? "Activate the source in trigger settings."
                        : webhook.data.kind === "mongodbTrigger"
                          ? "Activate the change stream in trigger settings."
                          : webhook.data.kind === "mysqlTrigger" ||
                              webhook.data.kind === "postgresTrigger"
                            ? "Activate polling in the trigger settings."
                            : googlePollerFor(webhook.data.kind)
                              ? "Activate Google polling in the trigger settings."
                              : webhook.data.kind === "notionTrigger"
                                ? "Activate Notion in the trigger settings."
                                : webhook.data.kind === "slackTrigger"
                                  ? "Activate Slack in the trigger settings."
                                  : webhook.data.kind === "githubTrigger"
                                    ? "Activate GitHub in the trigger settings."
                                    : "Listen for a test event in the trigger inspector."
                      : needsApproval
                        ? "Publish and run to request human approval."
                        : waitsForWebhook
                          ? "Publish and run to receive a webhook callback."
                          : callsWorkflow
                            ? "Publish and run to execute sub-workflows."
                            : databaseAction
                              ? "Publish and run to access the database."
                              : google
                                ? drive
                                  ? "Publish and run to access Google Drive."
                                  : sheets
                                    ? "Publish and run to access Google Sheets."
                                    : "Publish and run to send email."
                                : github
                                  ? "Publish and run to access GitHub."
                                  : slack
                                    ? "Publish and run to send a Slack message."
                                    : "Publish and run to send HTTP requests."
                    : run.active
                      ? "Wait for the current run to finish."
                      : (validation.issues[0]?.message ??
                        "Test workflow without a worker")
              }
              disabled={
                writing ||
                requiresRun ||
                busy ||
                !validation.valid ||
                run.active
              }
              onClick={() => perform("test")}
            />
            <WorkflowAction
              icon={Save}
              variant="outline"
              label="Save workflow"
              pending={pending === "save" || writing}
              hint={
                pending === "save" || writing
                  ? "Saving workflow…"
                  : savedCurrent
                    ? "All changes saved"
                    : !name.trim()
                      ? "Enter a workflow name before saving"
                      : (validation.issues.find((issue) => issue.blocksSave)
                          ?.message ?? "Save workflow")
              }
              disabled={busy || !canSave}
              onClick={() => perform("save")}
            />
            <WorkflowAction
              icon={CloudUpload}
              variant="secondary"
              label="Publish workflow"
              pending={pending === "publish"}
              hint={
                pending === "publish"
                  ? "Publishing workflow…"
                  : (validation.issues[0]?.message ??
                    (!savedCurrent
                      ? "Save changes before publishing"
                      : version.published
                        ? "This version is already published"
                        : "Publish workflow"))
              }
              disabled={
                busy || !validation.valid || !savedCurrent || version.published
              }
              onClick={() => setReview(true)}
            />
            <WorkflowAction
              icon={Bug}
              variant="outline"
              label="Debug workflow"
              hint={
                settingsTrigger
                  ? "Debugging is unavailable for webhook and error triggers."
                  : run.active
                    ? "Wait for the current run to finish before debugging."
                    : canRun
                      ? "Debug workflow with breakpoints"
                      : "Set breakpoints now. Save and publish to debug."
              }
              disabled={!canOpenDebugger}
              onClick={() => debug(true)}
            />
            {settingsTrigger && !run.activeRunId ? (
              <WorkflowAction
                icon={Settings2}
                label={
                  failure
                    ? "Error trigger settings"
                    : webhook && isSourceKind(webhook.data.kind)
                      ? sourceTriggers[webhook.data.kind].name +
                        " trigger settings"
                      : webhook?.data.kind === "mongodbTrigger"
                        ? "MongoDB trigger settings"
                        : webhook?.data.kind === "mysqlTrigger"
                          ? "MySQL trigger settings"
                          : webhook?.data.kind === "postgresTrigger"
                            ? "PostgreSQL trigger settings"
                            : "Webhook settings"
                }
                onClick={() => {
                  choose(settingsTrigger.id);
                  setInspectorView({
                    nodeId: settingsTrigger.id,
                    tab: "settings",
                  });
                }}
              />
            ) : (
              <RunButton
                canRun={canRun}
                busy={busy}
                starting={pending === "run"}
                cancelling={pending === "cancel"}
                activeRunId={run.activeRunId}
                start={() => perform("run")}
                cancel={() => perform("cancel")}
              />
            )}
          </TooltipProvider>
        </div>
      </header>
      <div className={s.workspace}>
        {compact ? (
          <>
            {center}
            <Sheet
              open={!!sheet}
              onOpenChange={(open) => {
                if (!open) setSheet(null);
              }}
            >
              <SheetContent
                side={sheet === "nodes" ? "left" : "right"}
                onOpenAutoFocus={(event) => {
                  if (
                    sheet === "inspector" &&
                    event.target instanceof HTMLElement
                  ) {
                    event.preventDefault();
                    event.target.focus();
                    return;
                  }
                  if (
                    paletteSearch.current &&
                    window.matchMedia("(pointer: fine)").matches
                  ) {
                    event.preventDefault();
                    paletteSearch.current.focus();
                  }
                }}
                onEscapeKeyDown={(event) => {
                  // Let the search input clear before dismissing the drawer.
                  if (
                    paletteSearch.current?.value &&
                    event.target === paletteSearch.current
                  )
                    event.preventDefault();
                }}
                showCloseButton={false}
                className={`w-[min(90vw,340px)] ${dragging ? s.dragSheet : ""}`}
              >
                <SheetTitle className="sr-only">
                  {sheet === "nodes" ? "Nodes" : "Inspector"}
                </SheetTitle>
                <SheetDescription className="sr-only">
                  Edit workflow nodes
                </SheetDescription>
                <div className="min-h-0 flex-1" inert={busy}>
                  {sheet === "nodes" ? left : right}
                </div>
              </SheetContent>
            </Sheet>
          </>
        ) : (
          <ResizablePanelGroup
            orientation="horizontal"
            groupRef={horizontal}
            id="builder-columns"
            defaultLayout={columns.defaultLayout}
            onLayoutChanged={columns.onLayoutChanged}
          >
            <ResizablePanel
              id="palette"
              {...palette.props}
              defaultSize={248}
              minSize={205}
              maxSize="32%"
              groupResizeBehavior="preserve-pixel-size"
            >
              <motion.div {...palette.content} inert={busy}>
                {left}
              </motion.div>
            </ResizablePanel>
            <ResizableHandle aria-label="Resize node palette" />
            <ResizablePanel id="workspace" minSize={355}>
              {center}
            </ResizablePanel>
            <ResizableHandle aria-label="Resize inspector" />
            <ResizablePanel
              id="inspector"
              {...inspector.props}
              defaultSize={300}
              minSize={240}
              maxSize="40%"
              groupResizeBehavior="preserve-pixel-size"
            >
              <motion.div {...inspector.content} inert={busy}>
                {!expanded && right}
              </motion.div>
            </ResizablePanel>
          </ResizablePanelGroup>
        )}
      </div>
      {review && version && (
        <PublishReview
          warnings={warnings}
          version={version}
          draft={toDraft({ name, nodes, edges, annotations })}
          close={() => setReview(false)}
          publish={() => {
            setReview(false);
            void perform("publish");
          }}
        />
      )}
      {expanded && current && (
        <NodeEditor
          key={current.id}
          node={current}
          compact={compact}
          close={() => setExpanded(false)}
        >
          {right}
        </NodeEditor>
      )}
    </motion.main>
  );
}
