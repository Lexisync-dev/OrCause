"use client";
import {
  Button,
  Input,
  Kbd,
  motionTiming,
  PageHeader,
  ResourceState,
  TooltipProvider,
  toast,
  WorkflowMark,
} from "@workflow/ui";
import {
  AppWindow,
  Blocks,
  ChevronRight,
  Copy,
  LayoutGrid,
  MousePointer2,
  PanelTop,
  Search,
  Shapes,
  TextCursorInput,
  X,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "../../components/layout/ThemeToggle";
import { type Category, examples, filterExamples } from "./examples";
import s from "./gallery.module.css";

const categories = {
  All: LayoutGrid,
  Actions: MousePointer2,
  Forms: TextCursorInput,
  Navigation: PanelTop,
  Overlays: AppWindow,
  Layout: Blocks,
  Feedback: Shapes,
};

async function copyImport(name: string) {
  try {
    await navigator.clipboard.writeText(
      `import { ${name} } from "@workflow/ui";`,
    );
    toast.success(`Copied ${name} import`);
  } catch {
    toast.error("Clipboard access is unavailable.");
  }
}

export function Gallery() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>("All");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function focus(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        event.target === document.body
      ) {
        event.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);
  const visible = filterExamples(category, query);
  return (
    <TooltipProvider>
      <header className={s.top}>
        <div className={s.bar}>
          <Link href="/" className={s.home}>
            <WorkflowMark /> Workflow Engine
          </Link>
          <span className={s.crumb}>
            <ChevronRight size={16} />
            Design system
          </span>
          <div className={s.search}>
            <Search size={19} />
            <Input
              ref={search}
              aria-label="Search components"
              type="search"
              placeholder="Search components"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
              }}
            />
            {query ? (
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  search.current?.focus();
                }}
              >
                <X />
              </Button>
            ) : (
              <Kbd>/</Kbd>
            )}
          </div>
          <ThemeToggle />
        </div>
      </header>
      <main className={s.main}>
        <PageHeader
          title="Design system"
          description={`${examples.length} interactive components from @workflow/ui`}
        />
        {!query && category === "All" && <Foundations />}
        <nav className={s.filters} aria-label="Component categories">
          {(Object.keys(categories) as Category[]).map((key) => {
            const Icon = categories[key];
            return (
              <Button
                key={key}
                variant={category === key ? "default" : "outline"}
                aria-pressed={category === key}
                onClick={() => setCategory(key)}
              >
                <Icon />
                {key === "All" ? "All components" : key}
              </Button>
            );
          })}
        </nav>
        <div className={s.grid}>
          {visible.map(({ name, label, example, group }) => (
            <article key={name} className={s.tile} aria-label={label} id={name}>
              <div className={s.stage}>{example}</div>
              <div className={s.caption}>
                <div>
                  <h2>{label}</h2>
                  <p>{group}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  title={`Copy ${name} import`}
                  aria-label={`Copy ${name} import`}
                  onClick={() => copyImport(name)}
                >
                  <Copy className="size-[17px]" />
                </Button>
              </div>
            </article>
          ))}
        </div>
        {!visible.length && (
          <ResourceState state="empty" title="No matching components">
            <Button
              variant="secondary"
              onClick={() => {
                setQuery("");
                setCategory("All");
              }}
            >
              Reset filters
            </Button>
          </ResourceState>
        )}
      </main>
    </TooltipProvider>
  );
}

const tones = [
  "background",
  "card",
  "muted",
  "border",
  "foreground",
  "primary",
  "execution-active",
  "success",
  "warning",
  "destructive",
] as const;
function MotionSamples() {
  const reduced = useReducedMotion();
  const [end, move] = useState(false);
  return (
    <div className="grid gap-3 text-xs">
      {Object.entries(motionTiming).map(([key, seconds]) => (
        <div
          key={key}
          className="grid items-center grid-cols-[5rem_1fr_4rem] gap-4"
        >
          <span>{key}</span>
          <div className="h-1 rounded-full bg-muted">
            <motion.div
              initial={false}
              className="h-full origin-left rounded-full bg-primary"
              animate={{ scaleX: end ? 1 : 0.12 }}
              transition={{ duration: reduced ? 0 : seconds, ease: "easeOut" }}
            />
          </div>
          <span>{Math.round(seconds * 1000)} ms</span>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <Button size="sm" variant="outline" onClick={() => move(!end)}>
          Preview motion
        </Button>
        {reduced && <span>Reduced motion enabled</span>}
      </div>
    </div>
  );
}
function Foundations() {
  const [view, show] = useState("Colors");
  return (
    <section
      aria-label="Design tokens"
      className="rounded-lg border bg-card p-4 sm:p-6"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-medium">
          Foundations{" "}
          <span className="text-sm font-normal text-muted-foreground dark:hidden">
            Lexisync Light
          </span>
          <span className="hidden text-sm font-normal text-muted-foreground dark:inline">
            Lexisync Dark
          </span>
        </h2>
        <div className="flex flex-wrap gap-1">
          {["Colors", "Type", "Spacing", "Elevation", "Motion"].map((key) => (
            <Button
              type="button"
              key={key}
              size="sm"
              variant={view === key ? "secondary" : "ghost"}
              aria-pressed={view === key}
              onClick={() => show(key)}
            >
              {key}
            </Button>
          ))}
        </div>
      </div>
      {view === "Motion" && <MotionSamples />}
      {view === "Colors" && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 xl:grid-cols-10">
          {tones.map((tone) => (
            <button
              type="button"
              className="group cursor-pointer text-left text-xs"
              key={tone}
              title={`Copy var(--${tone})`}
              aria-label={`Copy ${tone} token`}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`var(--${tone})`);
                  toast.success("Token copied");
                } catch {
                  toast.error("Clipboard unavailable");
                }
              }}
            >
              <span
                className="mb-2 block h-14 rounded-md border border-foreground/10 group-hover:ring-2 group-hover:ring-ring group-hover:ring-offset-2 group-hover:ring-offset-card"
                style={{ backgroundColor: `var(--${tone})` }}
              />
              {tone === "execution-active"
                ? "Execution"
                : tone[0].toUpperCase() + tone.slice(1)}
            </button>
          ))}
        </div>
      )}
      {view === "Type" && (
        <div className="space-y-2">
          <div className="text-page font-semibold tracking-tight">
            Workflow library
          </div>
          <div className="text-sm">Body · Fira Code · 14px</div>
          <div className="text-xs text-muted-foreground">Secondary · 12px</div>
          <code className="text-sm">
            <span className="text-syntax-field">$execution</span>
            <span className="text-syntax-keyword">.id</span>
          </code>
        </div>
      )}
      {view === "Spacing" && (
        <div className="flex flex-wrap items-end gap-6">
          {[1, 2, 3, 4, 6, 8, 12].map((n) => (
            <div key={n} className="text-xs">
              <div
                className="mb-2 w-10 rounded-sm bg-primary"
                style={{ height: `calc(var(--spacing) * ${n})` }}
              />
              {n * 4}px
            </div>
          ))}
        </div>
      )}
      {view === "Elevation" && (
        <div className="flex flex-wrap gap-6 py-3 text-sm">
          {["control", "menu", "dialog"].map((t) => (
            <div
              className="rounded-md border bg-popover px-6 py-3 capitalize"
              key={t}
              style={{ boxShadow: `var(--elevation-${t})` }}
            >
              {t}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
