"use client";

import { usePathname } from "next/navigation";
import { OfflineAccess } from "./OfflineAccess";
import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useT } from "@/components/LangProvider";

/**
 * Registreert de service worker en detecteert nieuwe deploys (via /api/version).
 * Bij een nieuwe versie verschijnt een onopdringerig balkje om te verversen —
 * geen automatische reload, zodat je nooit ingevulde sets verliest.
 */
export function AppUpdater() {
  const path = usePathname();
  const t = useT();
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    let current: string | null = null;
    async function check() {
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        if (!r.ok) return;
        const { v } = (await r.json()) as { v: string };
        if (!v) return;
        if (current === null) current = v;
        else if (v !== current) setUpdateReady(true);
      } catch {
        /* offline — negeren */
      }
    }

    check();
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    const iv = setInterval(check, 5 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(iv);
    };
  }, []);

  if (path === "/test") return null;
  const access = path !== "/dashboard" ? <OfflineAccess /> : null;
  if (!updateReady || path === "/offline") return access;

  return (
    <>
      {access}
      <div
        className="fixed inset-x-0 z-50 flex justify-center px-4"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 5rem)" }}
      >
        <button
          onClick={() => window.location.reload()}
          className="btn-primary rounded-full text-sm"
        >
          <RefreshCw aria-hidden="true" size={18} className="inline-block align-text-bottom" />{" "}
          {t("update.available")}
        </button>
      </div>
    </>
  );
}
