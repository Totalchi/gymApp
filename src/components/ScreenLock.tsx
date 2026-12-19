"use client";
import { useState, useEffect } from "react";
import { Sun, SunDim } from "lucide-react";
import { useT } from "./LangProvider";

// Opt-in for this workout only. The browser may release the lock on hide,
// or decline it when battery saver is active.
export function ScreenLock() {
  const t = useT();
  const [available, setAvailable] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [active, setActive] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => setAvailable("wakeLock" in navigator), []);
  useEffect(() => {
    if (!wanted) return;
    let disposed = false,
      requesting = false;
    let lock: WakeLockSentinel | undefined;
    async function acquire() {
      if (document.visibilityState !== "visible" || requesting || lock) return;
      requesting = true;
      try {
        const handle = await navigator.wakeLock.request("screen");
        if (disposed) {
          await handle.release();
          return;
        }
        lock = handle;
        setActive(true);
        handle.addEventListener(
          "release",
          () => {
            lock = undefined;
            if (!disposed) {
              setActive(false);
              if (document.visibilityState === "visible") {
                setError(true);
                setWanted(false);
              }
            }
          },
          { once: true },
        );
      } catch {
        if (!disposed) {
          setError(true);
          setWanted(false);
        }
      } finally {
        requesting = false;
      }
    }
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release().catch(() => {});
    };
  }, [wanted]);
  if (!available) return null;
  return (
    <>
      <button
        type="button"
        className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm text-muted aria-pressed:bg-primary/10 aria-pressed:text-primary"
        aria-pressed={active}
        onClick={() => {
          setError(false);
          setActive(false);
          setWanted(!wanted);
        }}
      >
        {active ? <Sun size={18} /> : <SunDim size={19} />}
        {t(active ? "log.awake" : "log.keepAwake")}
      </button>
      {error && (
        <span role="alert" className="text-xs text-warning">
          {t("log.noLock")}
        </span>
      )}
    </>
  );
}
