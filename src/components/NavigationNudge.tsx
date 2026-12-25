"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useNudge } from "@/lib/useRefresh";

/** Houdt een tik op een link of formulierknop in beweging tot de nieuwe pagina er staat. */
export function NavigationNudge() {
  const path = usePathname();
  // Elke tik telt opnieuw; een nieuwe pagina zet het weer stil.
  const [from, setFrom] = useState<string | null>(null);
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target || link.origin !== location.origin) return;
      if (link.pathname !== location.pathname) setFrom(location.pathname);
    };
    const submit = () => setFrom(location.pathname);
    document.addEventListener("click", click);
    document.addEventListener("submit", submit);
    return () => {
      document.removeEventListener("click", click);
      document.removeEventListener("submit", submit);
    };
  }, []);
  useEffect(() => setFrom(null), [path]);
  useNudge(from === path);
  return null;
}
