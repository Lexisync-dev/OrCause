import type { PlaygroundResult } from "@workflow/contracts";
import { DataViewer } from "@workflow/data-viewer";
import {
  Button,
  Spinner,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workflow/ui";
import {
  ChartColumn,
  ChartGantt,
  ChevronDown,
  ChevronRight,
  History,
  RefreshCw,
  ScrollText,
  SquareTerminal,
  Timer,
} from "lucide-react";
import { motion } from "motion/react";
import { useId, useState } from "react";
import s from "../builder.module.css";
import { ContinueRun } from "../debugger/Breakpoints";
import { DebugWatch } from "../debugger/DebugWatch";
import { Glyph } from "../nodes/NodeGlyph";
import { useBuilderStore } from "../stores/useBuilderStore";
import { ApprovalWait } from "./ApprovalWait";
import { CallbackWait } from "./CallbackWait";
import { ExecutionTimeline } from "./ExecutionTimeline";
import x from "./execution.module.css";
import { QuotaWait } from "./QuotaWait";
import { type HistoryDispatch, RunHistory } from "./RunHistory";
import type { Replay } from "./replay";

const executionViews = [
  { value: "results", label: "Execution results", Icon: SquareTerminal },
  { value: "history", label: "History", Icon: History },
  { value: "logs", label: "Logs", Icon: ScrollText },
  { value: "traces", label: "Traces", Icon: ChartGantt },
  { value: "metrics", label: "Metrics", Icon: ChartColumn },
] as const;

export function Results({
  onFrame,
  connected,
  onHistoryDispatch,
  workflowId,
  panelOpen,
  onFirstHistoryOpen,
  result,
  runId,
  refresh,
  retry,
  error,
  busy,
  close,
}: {
  onFrame: (frame?: Replay) => void;
  connected: boolean;
  onHistoryDispatch: HistoryDispatch;
  result?: PlaygroundResult;
  workflowId?: string;
  panelOpen: boolean;
  onFirstHistoryOpen: () => void;
  runId?: string | null;
  refresh?: () => void;
  retry?: () => void;
  error: string;
  busy: boolean;
  close: () => void;
}) {
  const indicatorId = useId();
  const view = useBuilderStore((s) => s.view);
  const onViewChange = useBuilderStore((s) => s.actions.setView);
  const nodes = useBuilderStore((s) => s.nodes);
  const [historyKey, setHistoryKey] = useState(view === "results" ? 0 : 1);
  return (
    <Tabs
      className={s.results}
      value={view}
      onValueChange={(next) => {
        const value = executionViews.find((view) => view.value === next)?.value;
        if (!value) return;
        if (value !== "results" && !historyKey) {
          setHistoryKey(1);
          onFirstHistoryOpen();
        }
        onViewChange(value);
      }}
    >
      <div className={s.heading}>
        <TabsList
          asChild
          variant="line"
          aria-label="Execution views"
          className={s.views}
        >
          <motion.div layoutScroll>
            <TooltipProvider delayDuration={250} disableHoverableContent>
              {executionViews.map(({ value, label, Icon }) => (
                <Tooltip key={value}>
                  <TabsTrigger value={value} asChild>
                    <TooltipTrigger aria-label={label}>
                      <Icon aria-hidden="true" className="size-[17px]" />
                      {view === value && (
                        <motion.span
                          aria-hidden="true"
                          className={s.viewIndicator}
                          layout="x"
                          layoutId={indicatorId}
                        />
                      )}
                    </TooltipTrigger>
                  </TabsTrigger>
                  <TooltipContent
                    side="bottom"
                    sideOffset={6}
                    align={value === "results" ? "start" : "center"}
                    collisionPadding={8}
                  >
                    {label}
                  </TooltipContent>
                </Tooltip>
              ))}
            </TooltipProvider>
          </motion.div>
        </TabsList>
        {view === "history" && workflowId && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Refresh history"
            title="Refresh history"
            onClick={() => setHistoryKey((n) => n + 1)}
          >
            <RefreshCw />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Collapse results"
          onClick={close}
        >
          <ChevronDown />
        </Button>
      </div>
      <TabsContent
        forceMount
        value="results"
        className={s.body}
        aria-live="polite"
      >
        {busy ? (
          <div className={s.empty}>
            <Spinner />
            Sending request…
          </div>
        ) : error ? (
          <div role="alert" className="p-4 text-sm text-destructive">
            {error}{" "}
            {runId && (
              <Button size="sm" variant="outline" onClick={refresh}>
                Refresh status
              </Button>
            )}
          </div>
        ) : runId && !result ? (
          <div className={s.empty}>
            <Spinner />
            Checking worker run…
          </div>
        ) : result ? (
          <Tabs animated defaultValue="output" className={x.results}>
            <div className={x.bar}>
              <TabsList aria-label="Result views" className={x.switcher}>
                <TabsTrigger value="output">Output</TabsTrigger>
                <TabsTrigger value="steps">
                  Steps ({result.attempts.length})
                </TabsTrigger>
                <TabsTrigger value="timeline">Timeline</TabsTrigger>
              </TabsList>
              <div className={x.summary}>
                <span title={runId ?? "Temporary preview"}>
                  {runId ? `Run ${runId.slice(0, 8)}` : "Preview"}
                </span>
                <StatusBadge variant="inline" status={result.status} />
                <span>
                  <Timer size={13} />
                  {result.durationMs} ms
                </span>
              </div>
            </div>
            {retry && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                Delivery unconfirmed.
                <Button size="sm" variant="outline" onClick={retry}>
                  Retry delivery
                </Button>
              </div>
            )}
            {result.errorMessage && (
              <p className="text-sm text-destructive">{result.errorMessage}</p>
            )}
            <TabsContent value="output">
              {result.wait?.breakpoint && runId ? (
                <>
                  <ContinueRun
                    failure={result.wait.failure}
                    key={
                      runId + result.wait.nodeKey + String(result.wait.failure)
                    }
                    id={runId}
                    nodeKey={result.wait.nodeKey}
                  />
                  {workflowId && (
                    <DebugWatch
                      key={runId + result.wait.nodeKey}
                      id={runId}
                      workflow={workflowId}
                      nodeKey={result.wait.nodeKey}
                    />
                  )}
                </>
              ) : result.wait?.approval && runId ? (
                <ApprovalWait
                  key={result.wait.approval.id}
                  approval={result.wait.approval}
                  runId={runId}
                  workflowId={workflowId}
                />
              ) : result.wait?.callback ? (
                <CallbackWait callback={result.wait.callback} />
              ) : result.wait?.childRunId ? (
                <p className="text-sm">
                  Waiting for sub-workflow run{" "}
                  {result.wait.childRunId.slice(0, 8)}
                </p>
              ) : result.wait?.rateLimit ? (
                <QuotaWait
                  quota={result.wait.rateLimit}
                  node={result.wait.nodeKey}
                  resumeAt={result.wait.resumeAt}
                />
              ) : result.wait?.resumeAt ? (
                <p className="text-sm">
                  Waiting until{" "}
                  <time dateTime={result.wait.resumeAt}>
                    {new Date(result.wait.resumeAt).toLocaleString(undefined, {
                      timeZoneName: "short",
                    })}
                  </time>
                </p>
              ) : result.status === "queued" || result.status === "running" ? (
                <p className="flex items-center gap-2 text-sm">
                  <Spinner />
                  {result.status === "queued"
                    ? "Waiting for a worker…"
                    : "Worker is executing the workflow…"}
                </p>
              ) : result.status === "cancelled" ? (
                <p className="text-sm text-muted-foreground">
                  Run cancelled. Open History to inspect recorded steps.
                </p>
              ) : result.output === null ? (
                <p className={x.muted}>No output recorded.</p>
              ) : (
                <DataViewer
                  initial="JSON"
                  value={result.output}
                  label="workflow output"
                  segmented
                />
              )}
            </TabsContent>
            <TabsContent value="timeline">
              {panelOpen && view === "results" && (
                <ExecutionTimeline
                  key={runId ?? "preview"}
                  result={result}
                  connected={connected}
                  onFrame={onFrame}
                />
              )}
            </TabsContent>
            <TabsContent value="steps">
              {!result.attempts.length && (
                <p className={x.muted}>No steps recorded yet.</p>
              )}
              {result.attempts.map((attempt, index) => {
                const node = nodes.find((n) => n.id === attempt.nodeKey);
                const label = node?.data.label || attempt.nodeKey;
                return (
                  <details
                    className={x.step}
                    key={JSON.stringify([attempt.nodeKey, index])}
                  >
                    <summary>
                      <ChevronRight size={14} />
                      {node && <Glyph kind={node.data.kind} />}
                      <span title={label}>{label}</span>
                      <StatusBadge
                        variant="inline"
                        status={
                          attempt.handled ? "error handled" : attempt.status
                        }
                      />
                    </summary>
                    {attempt.output === null ? (
                      <p className={x.muted}>No recorded output</p>
                    ) : (
                      <DataViewer
                        initial="JSON"
                        value={attempt.output}
                        label={label}
                      />
                    )}
                  </details>
                );
              })}
            </TabsContent>
          </Tabs>
        ) : (
          <div className={s.empty}>
            <SquareTerminal size={21} />
            <strong>No results yet</strong>
            <span>
              Test a draft or run a published workflow to see results.
            </span>
          </div>
        )}
      </TabsContent>
      <TabsContent
        forceMount
        value={view === "results" ? "history" : view}
        className={s.history}
      >
        {!workflowId ? (
          <div className={s.empty}>
            Save this workflow to start tracking worker runs.
          </div>
        ) : (
          historyKey > 0 && (
            <RunHistory
              key={historyKey}
              onHistoryDispatch={onHistoryDispatch}
              workflowId={workflowId}
              active={view !== "results" && panelOpen}
              diagnostic={
                view === "results" || view === "history" ? undefined : view
              }
              initialRunId={view === "history" ? undefined : runId}
            />
          )
        )}
      </TabsContent>
    </Tabs>
  );
}
