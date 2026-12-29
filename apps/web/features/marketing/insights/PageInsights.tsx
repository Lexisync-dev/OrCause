"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { conversion } from "./conversion";

export function PageInsights() {
  const path = usePathname();
  const previous = useRef("");
  useEffect(() => {
    if (previous.current === path) return;
    previous.current = path;
    conversion("page_view");
  }, [path]);
  useEffect(() => {
    function track(event: MouseEvent) {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const href = event.target.closest("a")?.getAttribute("href");
      if (href?.startsWith("/builder?")) conversion("builder_clicked");
      if (href?.startsWith("/templates?id=")) conversion("template_clicked");
    }
    document.addEventListener("click", track);
    return () => document.removeEventListener("click", track);
  }, []);
  return null;
}
