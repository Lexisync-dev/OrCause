"use client";
import { toast } from "@workflow/ui";
import { useEffect, useState } from "react";
export function savedIds(text: string | null, limit: number): string[] {
  try {
    const raw = JSON.parse(text ?? "[]");
    return Array.isArray(raw)
      ? [
          ...new Set(
            raw.filter((v) => typeof v === "string" && v.length <= 200),
          ),
        ].slice(0, limit)
      : [];
  } catch {
    return [];
  }
}
export function useSavedIds(key: string, limit = 100) {
  const [ids, set] = useState<string[]>([]);
  useEffect(() => {
    function read() {
      try {
        set(savedIds(localStorage.getItem(key), limit));
      } catch {
        set([]);
      }
    }
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, [key, limit]);
  function remember(id: string, toggle = false) {
    const rest = ids.filter((v) => v !== id);
    const next =
      toggle && rest.length < ids.length ? rest : [id, ...rest].slice(0, limit);
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      toast.warning("Browser storage unavailable. Changes are temporary.");
    }
  }
  return { ids, remember };
}
