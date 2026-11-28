"use client";

import { useEffect, useRef } from "react";
import { trackEvent } from "@/lib/analytics";

const INTERVAL_MS = 30000; // 30 sekund
const MAX_TRACKED = 10; // max 10 tiků = 5 minut

export function useTimeOnPage() {
  const countRef = useRef(0);

  useEffect(() => {
    countRef.current = 0; // reset při každé nové stránce

    const interval = setInterval(() => {
      // Netiká, když je karta na pozadí — jinak nafukuje engagement
      // u návštěvníků, kteří web nechali otevřený a odešli.
      if (document.visibilityState !== "visible") return;

      if (countRef.current >= MAX_TRACKED) {
        clearInterval(interval);
        return;
      }

      countRef.current += 1;
      const seconds = (countRef.current * INTERVAL_MS) / 1000;
      trackEvent("time_on_page", {
        seconds,
        page_path: window.location.pathname,
      });
    }, INTERVAL_MS);

    return () => clearInterval(interval);
  }, []);
}
