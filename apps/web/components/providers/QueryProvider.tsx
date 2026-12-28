"use client";
import { QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { createQueryClient } from "../../lib/query/client";

import { preferencesKey, usePreferences } from "../../lib/stores/preferences";
export function QueryProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const { hydrate } = usePreferences.getState();
    hydrate();
    function sync(event: StorageEvent) {
      if (event.key === preferencesKey || event.key === null) hydrate();
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const [client] = useState(createQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
