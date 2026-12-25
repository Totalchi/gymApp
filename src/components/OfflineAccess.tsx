"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useRefresh } from "@/lib/useRefresh";
import { Cloud, CloudOff, ChevronRight, RefreshCw } from "lucide-react";
import { useLang } from "./LangProvider";
import { changed, drain, drafts, kitForDevice, notify, owner, prepare, queued } from "@/lib/device";

export function OfflineAccess() {
  const path = usePathname(),
    refreshPage = useRefresh(),
    en = useLang() === "en";
  const [state, setState] = useState({
    ready: false,
    offline: false,
    pending: 0,
    resume: false,
    failed: false,
    auth: false,
  });
  const [success, setSuccess] = useState(false);
  const dashboard = path === "/dashboard";
  useEffect(() => {
    if (!owner() || /^\/(login|register|forgot|reset|auth)/.test(path)) return;
    let live = true,
      failed = false,
      timeout: number | undefined;
    const id = owner();
    let refreshPlans = false;
    try {
      refreshPlans = dashboard && sessionStorage.getItem("gym-plans-changed") === "1";
      if (path.startsWith("/routines/")) sessionStorage.setItem("gym-plans-changed", "1");
    } catch {}

    async function read() {
      try {
        const [kit, list] = await Promise.all([kitForDevice(), queued()]);
        const shell = !!(await caches.match("/offline", { ignoreVary: true }));
        if (live && owner() === id)
          setState({
            ready: !!kit && shell,
            offline: !navigator.onLine,
            pending: list.length,
            resume: drafts().some((d) => d.local),
            failed,
            auth: list.some((j) => j.problem === 401),
          });
      } catch {
        if (live) setState((v) => ({ ...v, failed: true }));
      }
    }
    function sync() {
      if (document.visibilityState === "hidden") return;
      void read();
      void drain().catch(() => {});
    }
    function saved() {
      if (navigator.onLine) void prepare(true).catch(() => {});
      if (!live) return;
      setSuccess(true);
      clearTimeout(timeout);
      timeout = window.setTimeout(() => setSuccess(false), 5000);
      if (dashboard || path === "/history" || path === "/progress") refreshPage();
    }
    function message(e: MessageEvent) {
      if (e.data?.type === "training-synced") {
        notify();
        saved();
      }
    }
    async function init() {
      if (!("serviceWorker" in navigator)) throw Error();
      const registration = await navigator.serviceWorker.ready;
      if (!live) return;
      const res = await fetch("/api/version", { cache: "no-store" });
      const { v } = await res.json();
      const channel = new MessageChannel();
      const installed = new Promise<boolean>((resolve) => {
        channel.port1.onmessage = (e) => resolve(e.data);
        setTimeout(() => resolve(false), 25000);
      });
      registration.active?.postMessage({ type: "prepare-training", version: v }, [channel.port2]);
      if (!(await installed)) throw Error();
    }
    function start(event: SubmitEvent) {
      if (navigator.onLine || !(event.target instanceof HTMLFormElement)) return;
      const form = new FormData(event.target);
      if (!form.has("day_name")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      location.assign("/offline?start=" + encodeURIComponent(String(form.get("day_id") ?? "free")));
    }
    function download() {
      if (!navigator.onLine) return;
      failed = false;
      void Promise.all([
        prepare(refreshPlans || path.startsWith("/routines/") || path.endsWith("/done")).then(
          () => {
            if (refreshPlans) sessionStorage.removeItem("gym-plans-changed");
          },
        ),
        init(),
      ])
        .catch(() => {
          failed = true;
        })
        .finally(read);
    }
    sync();
    download();
    if (dashboard || path.startsWith("/routines/"))
      document.addEventListener("submit", start, true);
    const timer = setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible") void drain().catch(() => {});
    }, 30000);
    window.addEventListener(changed, read);
    window.addEventListener("gym-synced", saved);
    window.addEventListener("online", sync);
    window.addEventListener("online", download);
    window.addEventListener("offline", read);
    document.addEventListener("visibilitychange", sync);
    navigator.serviceWorker?.addEventListener("message", message);
    navigator.serviceWorker?.addEventListener("controllerchange", read);
    return () => {
      live = false;
      document.removeEventListener("submit", start, true);
      clearTimeout(timeout);
      clearInterval(timer);
      window.removeEventListener(changed, read);
      window.removeEventListener("gym-synced", saved);
      window.removeEventListener("online", sync);
      window.removeEventListener("online", download);
      window.removeEventListener("offline", read);
      document.removeEventListener("visibilitychange", sync);
      navigator.serviceWorker?.removeEventListener("message", message);
      navigator.serviceWorker?.removeEventListener("controllerchange", read);
    };
  }, [path, dashboard, refreshPage]);
  if (
    path === "/offline" ||
    path.startsWith("/workout/") ||
    (!dashboard && (!state.offline || !state.ready))
  )
    return null;
  if (!dashboard && /^\/(login|register|forgot|reset|auth)/.test(path)) return null;
  const important = state.offline || state.resume || !!state.pending;
  const title = state.auth
    ? en
      ? "Sign in again to sync"
      : "Log opnieuw in om te synchroniseren"
    : state.pending
      ? en
        ? state.pending + " waiting to sync"
        : state.pending + " te synchroniseren"
      : state.resume
        ? en
          ? "Resume offline workout"
          : "Offline training hervatten"
        : state.offline && state.ready
          ? en
            ? "Train offline"
            : "Offline trainen"
          : success
            ? en
              ? "Training synced"
              : "Training gesynchroniseerd"
            : state.ready
              ? en
                ? "Ready for offline training"
                : "Klaar voor offline trainen"
              : state.failed
                ? en
                  ? "Offline setup unavailable"
                  : "Offline voorbereiding mislukt"
                : en
                  ? "Preparing offline training…"
                  : "Offline training voorbereiden…";
  const Icon =
    state.offline || (state.failed && !state.ready) ? CloudOff : !state.ready ? RefreshCw : Cloud;
  return (
    <a
      href={state.auth ? "/login" : "/offline"}
      className={
        "flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium " +
        (dashboard ? "mb-3 " : "fixed inset-x-4 bottom-24 z-40 shadow-lg ") +
        (important ? "bg-primary text-canvas" : "bg-surface text-muted")
      }
    >
      <Icon size={17} />
      {title}
      <ChevronRight size={17} className="ml-auto" />
    </a>
  );
}
