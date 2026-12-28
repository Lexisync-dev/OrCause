"use client";

import {
  Button,
  motionPresets,
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  WorkflowMark,
} from "@workflow/ui";
import {
  Activity,
  Bell,
  BookOpen,
  ChartColumn,
  ChevronRight,
  KeyRound,
  LayoutDashboard,
  Menu,
  Network,
  PanelLeft,
  Settings,
  Workflow,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useId, useState } from "react";
import { useContentTransition } from "../shared/useContentTransition";
import { Commands } from "./Commands";
import { ThemeToggle } from "./ThemeToggle";
import s from "./workspace.module.css";

const navigation = [
  [
    { href: "/", label: "Workflows", icon: Workflow },
    { href: "/templates", label: "Templates", icon: BookOpen },
  ],
  [
    { href: "/executions", label: "Executions", icon: Activity },
    { href: "/analytics", label: "Analytics", icon: ChartColumn },
    { href: "/dependencies", label: "Dependencies", icon: Network },
    { href: "/credentials", label: "Credentials", icon: KeyRound },
    { href: "/notifications", label: "Notifications", icon: Bell },
  ],
  [
    { href: "/design-system", label: "Design system", icon: LayoutDashboard },
    { href: "/settings", label: "Settings", icon: Settings },
  ],
];
const pages = new Map(
  navigation.flat().map(({ href, label }) => [href, label]),
);
pages.set("/versions", "Version history");

function Navigation({
  page,
  collapsed = false,
  close,
}: {
  page: string;
  collapsed?: boolean;
  close?: () => void;
}) {
  const indicator = useId();
  const reduced = useReducedMotion();
  const active = page === "Version history" ? "Workflows" : page;
  return (
    <motion.nav layoutScroll aria-label="Workspace" className={s.navigation}>
      <Link
        href="/"
        className={s.brand}
        onClick={close}
        aria-label="Workflow Engine"
      >
        <WorkflowMark />
        {!collapsed && "Workflow Engine"}
      </Link>
      {navigation.map((group, index) => (
        <div
          key={group[0].href}
          className={
            index === navigation.length - 1
              ? `${s.group} ${s.utilities}`
              : s.group
          }
        >
          {group.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              title={label}
              aria-label={label}
              aria-current={
                page === label
                  ? "page"
                  : page === "Version history" && href === "/"
                    ? "location"
                    : undefined
              }
              className={s.item}
              onClick={close}
            >
              {label === active && (
                <motion.span
                  aria-hidden
                  className={s.current}
                  layoutId={reduced ? undefined : indicator}
                  transition={motionPresets.layout}
                />
              )}
              <Icon size={17} strokeWidth={1.8} />
              {!collapsed && label}
            </Link>
          ))}
        </div>
      ))}
    </motion.nav>
  );
}
export function WorkspaceShell({
  children,
  bell,
}: {
  children: ReactNode;
  bell: ReactNode;
}) {
  const pathname = usePathname();
  const page = pages.get(pathname) ?? "Workspace";
  const scope = useContentTransition<HTMLElement>(pathname, true);
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("workflow:sidebar") === "compact");
    } catch {}
  }, []);
  function toggleSidebar() {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem("workflow:sidebar", collapsed ? "open" : "compact");
    } catch {}
  }
  return (
    <div className={s.shell}>
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <aside className={s.sidebar} data-compact={collapsed}>
        <Navigation page={page} collapsed={collapsed} />
      </aside>
      <div className="min-w-0 flex-1">
        <header className={s.top}>
          <Button
            size="icon-sm"
            variant="ghost"
            className="hidden md:inline-flex"
            aria-label="Toggle sidebar"
            aria-expanded={!collapsed}
            onClick={toggleSidebar}
          >
            <PanelLeft />
          </Button>
          <Sheet open={menu} onOpenChange={setMenu}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="md:hidden"
                aria-label="Open navigation"
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64">
              <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
              <Navigation page={page} close={() => setMenu(false)} />
            </SheetContent>
          </Sheet>
          <Link href="/" className="text-muted-foreground hover:underline">
            Workspace
          </Link>
          <ChevronRight size={14} className="text-muted-foreground" />
          {page === "Version history" && (
            <>
              <Link href="/">Workflows</Link>
              <ChevronRight size={14} />
            </>
          )}
          <span className="mr-auto truncate">{page}</span>
          <Commands />
          {bell}
          <ThemeToggle />
        </header>
        <main ref={scope} id="workspace-main" tabIndex={-1} className={s.main}>
          {children}
        </main>
      </div>
    </div>
  );
}
