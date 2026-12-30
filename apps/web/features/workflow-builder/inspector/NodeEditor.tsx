import { DataViewer } from "@workflow/data-viewer";
import { MappingTarget } from "@workflow/expression-editor";
import {
  Button,
  Choice,
  ChoiceOption,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  motionTiming,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useDefaultLayout,
} from "@workflow/ui";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightFromLine,
  ArrowRightToLine,
  FlaskConical,
  Pin,
  PinOff,
  SlidersHorizontal,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { type ReactNode, useState } from "react";
import { PreviewSourceSelect } from "../expressions/ExpressionPreview";
import { togglePin } from "../expressions/expression-preview";
import type { Tile } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";
import { Fixtures } from "./Fixtures";
import { NodeInput, useNodeInput } from "./NodeInput";
import { NodeTest, useNodeTest } from "./NodeTest";
import s from "./node-editor.module.css";

export function NodeEditor({
  node,
  children,
  compact,
  close,
}: {
  node: Tile;
  children: ReactNode;
  compact: boolean;
  close: () => void;
}) {
  const layout = useDefaultLayout({ id: "builder-node-columns-v1" });
  const nodes = useBuilderStore((s) => s.nodes);
  const select = useBuilderStore((s) => s.actions.select);
  const index = nodes.findIndex((n) => n.id === node.id);
  function navigate(delta: number) {
    const next = nodes[index + delta];
    if (next && !test.pending) select(next.id);
  }
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const [tab, setTab] = useState("Node");
  const preview = useBuilderStore((s) => s.preview);
  const input = useNodeInput(node);
  const [isolated, setIsolated] = useState(false);
  const manual = useBuilderStore((s) =>
    s.nodes.some((n) => n.data.kind === "manual"),
  );
  const pin =
    preview.source === "pinned" && input.value !== undefined
      ? input.selected?.id
      : undefined;
  const canRunPath =
    !!pin ||
    (manual &&
      !input.selected &&
      !preview.overrideInput &&
      (preview.source === "sample" || preview.source === "path"));
  const through = canRunPath && !isolated;
  const test = useNodeTest(
    node,
    input.value,
    through,
    input.data.sample,
    () => setTab("Output"),
    pin,
  );
  const snapshot = test.snapshot ?? input.snapshot;

  const output = snapshot?.ports?.get(node.id);
  const setPreview = useBuilderStore((s) => s.actions.setPreview);
  const pinned = preview.pinned?.ports?.has(node.id);
  const reduced = useReducedMotion();
  const [port, setPort] = useState("");
  const ports = Object.keys(output ?? {});
  const activePort = ports.includes(port) ? port : ports[0];
  const panes = [
    {
      title: "Input",
      icon: ArrowRightToLine,
      content: (
        <>
          {!compact && <div ref={setTarget} />}
          {canRunPath && (
            <div className={s.mode}>
              <Switch
                id="isolated-test"
                size="sm"
                checked={isolated}
                disabled={test.pending}
                onCheckedChange={setIsolated}
              />
              <label
                htmlFor="isolated-test"
                title="Skip upstream steps and test with the displayed input"
              >
                Test only this node
              </label>
            </div>
          )}
          {through && (
            <p className={s.hint}>
              {pin
                ? "Starting from pinned data"
                : "Starting from the manual trigger"}
            </p>
          )}
          <NodeInput input={input} />
        </>
      ),
    },
    {
      title: "Node",
      icon: SlidersHorizontal,
      content: (
        <MappingTarget.Provider value={compact ? null : target}>
          {children}
        </MappingTarget.Provider>
      ),
    },
    {
      title: "Output",
      icon: ArrowRightFromLine,
      content: (
        <>
          {test.reason && <NodeTest test={test} />}
          {test.pending ? (
            <p role="status">Testing…</p>
          ) : test.error ? (
            <p role="alert">{test.error}</p>
          ) : (
            <>
              {test.data && (
                <p
                  role="status"
                  className={s.result}
                  data-success={test.data.status === "succeeded"}
                >
                  {test.through ? "Path test" : "Isolated test"} ·{" "}
                  {test.data.status} · {test.data.durationMs} ms
                </p>
              )}
              {test.data?.errorMessage && (
                <p
                  role="alert"
                  className="my-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm leading-relaxed text-destructive"
                >
                  {test.data.errorMessage}
                </p>
              )}
              <Fixtures
                key={node.id}
                node={node}
                input={input.value}
                output={output}
              />
              {(pinned || output) && (
                <Button
                  variant="outline"
                  size="sm"
                  title="Pinned data stays in this tab and is never published"
                  onClick={() =>
                    setPreview(togglePin(preview, node.id, snapshot))
                  }
                >
                  {pinned ? <PinOff /> : <Pin />}
                  {pinned ? "Unpin output" : "Pin output"}
                </Button>
              )}
              {output === undefined ? (
                test.data ? (
                  test.data.status === "succeeded" ? (
                    <p>This node was skipped. Check the upstream branch.</p>
                  ) : null
                ) : (
                  <div className={s.empty}>
                    <FlaskConical size={23} />
                    <strong>No output yet</strong>
                    <p>
                      {test.reason
                        ? "Choose a recorded run in History to inspect its output."
                        : "Test this node or select a recorded run in History."}
                    </p>
                  </div>
                )
              ) : (
                <>
                  {!test.data && (
                    <p className={s.hint}>
                      {snapshot?.label} · Recorded output
                    </p>
                  )}
                  {ports.length > 1 && (
                    <Choice
                      aria-label="Output port"
                      value={activePort}
                      onValueChange={setPort}
                    >
                      {ports.map((name) => (
                        <ChoiceOption key={name} value={name}>
                          {name}
                        </ChoiceOption>
                      ))}
                    </Choice>
                  )}
                  {activePort && (
                    <motion.div
                      key={activePort}
                      initial={reduced ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16 }}
                    >
                      <DataViewer
                        compare={input.value}
                        value={output[activePort]}
                        label={activePort}
                      />
                    </motion.div>
                  )}
                  {!Object.keys(output).length && <p>No ports emitted data.</p>}
                </>
              )}
            </>
          )}
        </>
      ),
    },
  ];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className={s.editor}
        onKeyDown={(event) => {
          if (
            event.altKey &&
            ["ArrowLeft", "ArrowRight"].includes(event.key) &&
            !event.defaultPrevented
          ) {
            event.preventDefault();
            event.stopPropagation();
            navigate(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <div className={s.bar}>
          <DialogTitle className="truncate text-sm">Node editor</DialogTitle>
          <DialogDescription className="sr-only">
            Changes apply directly to the workflow draft.
          </DialogDescription>

          <nav className="flex items-center gap-1" aria-label="Node navigation">
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={!index || !!test.pending}
              title="Previous node (Alt + Left)"
              aria-label="Previous node"
              onClick={() => navigate(-1)}
            >
              <ArrowLeft />
            </Button>
            <span className="text-xs tabular-nums text-muted-foreground">
              {index + 1} / {nodes.length}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={index >= nodes.length - 1 || !!test.pending}
              title="Next node (Alt + Right)"
              aria-label="Next node"
              onClick={() => navigate(1)}
            >
              <ArrowRight />
            </Button>
          </nav>
          <PreviewSourceSelect />
          {!test.reason && <NodeTest test={test} />}
          <Button variant="outline" size="sm" onClick={close}>
            Done
          </Button>
        </div>
        {compact ? (
          <Tabs
            animated
            value={tab}
            onValueChange={setTab}
            className={s.mobile}
          >
            <TabsList aria-label="Node editor views">
              {panes.map((p) => (
                <TabsTrigger value={p.title} key={p.title}>
                  {p.title}
                </TabsTrigger>
              ))}
            </TabsList>
            {panes.map((p) => (
              <TabsContent
                value={p.title}
                forceMount
                asChild
                key={p.title}
                hidden={tab !== p.title}
              >
                <motion.div
                  initial={false}
                  animate={{ opacity: tab === p.title ? 1 : 0 }}
                  transition={{ duration: reduced ? 0 : motionTiming.fast }}
                  className={p.title === "Node" ? s.parameters : s.data}
                >
                  {p.content}
                </motion.div>
              </TabsContent>
            ))}
          </Tabs>
        ) : (
          <ResizablePanelGroup
            orientation="horizontal"
            id="node-editor"
            defaultLayout={layout.defaultLayout}
            onLayoutChanged={layout.onLayoutChanged}
          >
            {panes.flatMap(({ title, content, icon: Icon }, i) => [
              i > 0 ? (
                <ResizableHandle
                  key={`${title}-handle`}
                  aria-label={`Resize ${title}`}
                />
              ) : null,
              <ResizablePanel
                key={title}
                id={title}
                defaultSize={i === 1 ? "38%" : "31%"}
                minSize={i === 1 ? 285 : 195}
              >
                <section aria-label={title} className={s.pane}>
                  <h3>
                    <Icon size={15} aria-hidden="true" />
                    {title}
                    {i === 2 && ports.length > 0 && (
                      <small>
                        {ports.length} {ports.length === 1 ? "port" : "ports"}
                      </small>
                    )}
                  </h3>
                  <div className={i === 1 ? s.parameters : s.data}>
                    {content}
                  </div>
                </section>
              </ResizablePanel>,
            ])}
          </ResizablePanelGroup>
        )}
      </DialogContent>
    </Dialog>
  );
}
