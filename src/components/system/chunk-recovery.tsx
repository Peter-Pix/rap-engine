"use client";

import { useEffect } from "react";
import { isChunkLoadError } from "@/lib/system/chunk-error";

/**
 * ChunkRecovery — jednou za relaci zkusí znovu načíst stránku, když selže
 * načtení JS chunku (typicky po deployi, kdy má uživatel otevřenou starou verzi).
 *
 * Proč: bez toho uživatel vidí error boundary a odejde. S tím se stránka
 * načte znovu z nového deploymentu a funguje.
 *
 * Pojistky:
 *  - jen jednou za session (sessionStorage), aby nevznikl reload loop;
 *  - jen pro chyby typu „chunk", ne pro skutečné chyby aplikace;
 *  - naslouchá i na `unhandledrejection` (dynamic import rejectuje promise).
 *
 * (23. 12. 2026)
 */
const KEY = "4rap-chunk-reloaded";

export function ChunkRecovery() {
  useEffect(() => {
    const reloadOnce = (reason: unknown) => {
      if (!isChunkLoadError(reason)) return;
      try {
        if (sessionStorage.getItem(KEY) === "1") return; // už jednou, dost
        sessionStorage.setItem(KEY, "1");
      } catch {
        return; // soukromý režim bez storage → radši nic
      }
      window.location.reload();
    };

    const onError = (e: ErrorEvent) => reloadOnce(e.message);
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      reloadOnce(typeof r === "string" ? r : r?.message);
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
