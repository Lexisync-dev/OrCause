"use client";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "../brand/Brand";
import s from "../styles/site.module.css";

const navigation = [
  ["Features", "/orcause/features"],
  ["Integrations", "/orcause/integrations"],
  ["Templates", "/orcause/use-cases"],
  ["Nodes", "/orcause/nodes"],
  ["Self-hosting", "/orcause#self-hosting"],
  ["Docs", "/orcause/docs"],
];

export function Header() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const path = usePathname();
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    function sync() {
      setSolid(window.scrollY > 16);
    }
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    return () => window.removeEventListener("scroll", sync);
  }, []);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (
        event.target instanceof Node &&
        !header.current?.contains(event.target)
      )
        setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);
  return (
    <header className={s.header} data-solid={solid || open} ref={header}>
      <div className={s.bar}>
        <Brand onClick={() => setOpen(false)} />
        <button
          type="button"
          className={s.menu}
          ref={toggle}
          aria-label="Navigation menu"
          aria-controls="marketing-nav"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav aria-label="Main" id="marketing-nav" data-open={open}>
          {navigation.map(([name, url]) => (
            <Link
              aria-current={
                path === url || path.startsWith(`${url}/`) ? "page" : undefined
              }
              key={name}
              href={url}
              onClick={() => setOpen(false)}
            >
              {name}
            </Link>
          ))}
        </nav>
        <div className={s.account}>
          <a href="/">Log in</a>
          <Link
            className={s.primary}
            href="/orcause#demo"
            onClick={() => setOpen(false)}
          >
            Try a workflow
          </Link>
        </div>
      </div>
    </header>
  );
}
