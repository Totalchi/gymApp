"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";

/**
 * React mist soms het signaal dat nieuwe gegevens binnen zijn en toont ze dan pas bij
 * de volgende wijziging op het scherm. Zolang er iets loopt, geven we zelf een zetje.
 * De pauzes worden langer, zodat een trage telefoon rustig kan doorrenderen.
 */
export function useNudge(active: boolean) {
  const [, nudge] = useState(0);
  useEffect(() => {
    if (!active) return;
    let wait = 250;
    let timer = setTimeout(function tick() {
      nudge((n) => n + 1);
      wait *= 1.6;
      if (wait < 6000) timer = setTimeout(tick, wait);
    }, wait);
    return () => clearTimeout(timer);
  }, [active]);
}

/** router.refresh() die het resultaat ook echt toont. */
export function useRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useNudge(pending);
  return useCallback(() => startTransition(() => router.refresh()), [router]);
}
