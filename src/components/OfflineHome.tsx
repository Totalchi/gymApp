"use client";
import { markOpen } from "@/lib/quality";
import { PlanPhotos } from "./PlanPhotos";
import { displayKg } from "@/lib/units";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Dumbbell,
  Play,
  RefreshCw,
  WifiOff,
  Check,
} from "lucide-react";
import { OfflineControl } from "./OfflineControl";
import { Backup, Restore } from "./OfflineBackup";
import { WorkoutLogger } from "./WorkoutLogger";
import { UnitProvider } from "./UnitProvider";
import { LangProvider } from "./LangProvider";
import {
  changed,
  drain,
  drafts,
  forget,
  notify,
  kitForDevice,
  owner,
  prepare,
  queued,
  remember,
  saveSeparate,
  type Queued,
} from "@/lib/device";
import { planSnapshot, planGroups, type Kit, type Opening, type Plan } from "@/lib/offlineTraining";
import { volumeOf } from "@/lib/training";

export function OfflineHome() {
  const [kit, setKit] = useState<Kit>();
  const [busy, setBusy] = useState(true);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState(false);
  const [active, setActive] = useState<Opening>();
  const [sessions, setSessions] = useState<Opening[]>([]);
  const [list, setList] = useState<Queued[]>([]);
  const [saved, setSaved] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [slow, setSlow] = useState(false);
  const begin = useCallback((kit: Kit, plan?: Plan, replace = false) => {
    try {
      const performedAt = new Date().toISOString();
      const targets = plan ? planSnapshot(kit, plan, performedAt) : undefined;
      const data: Opening = {
        unit: kit.unit,
        owner: kit.owner,
        local: true,
        sessionId: crypto.randomUUID(),
        dayName: plan?.name ?? (kit.lang === "en" ? "Free workout" : "Vrije training"),
        dayId: plan?.id,
        routineId: plan?.routineId,
        performedAt,
        targets,
        initialGroups: plan ? planGroups(kit, plan, targets) : [],
        initialNotes: "",
      };
      markOpen();
      remember(data);
      void navigator.storage?.persist?.().catch(() => {});
      const href = "/offline?resume=" + data.sessionId;
      if (replace) location.replace(href);
      else location.assign(href);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    let live = true,
      first = true;
    const initialOwner = owner();
    async function read() {
      try {
        const [data, jobs] = await Promise.all([kitForDevice(), queued()]);
        if (!live) return;
        setKit(data);
        setList(jobs);
        const pending = drafts().filter((d) => !jobs.some((j) => j.sessionId === d.sessionId));
        setSessions(pending);
        if (first) {
          const params = new URLSearchParams(location.search);
          const id = params.get("resume"),
            choice = params.get("start");
          setSlow(params.has("slow"));
          const plan = data?.plans.find((p) => p.id === choice);
          first = false;
          if (data && choice && (plan || choice === "free")) {
            begin(data, plan, true);
            return;
          }
          setActive(pending.find((s) => s.sessionId === id));
        }
      } catch {
        setError(true);
      } finally {
        setBusy(false);
      }
    }
    const status = () => {
      setOnline(navigator.onLine);
      void read();
    };
    const success = () => {
      setSaved(true);
      void read();
    };
    const check = () => {
      if (document.visibilityState === "visible") {
        if (owner() !== initialOwner) location.reload();
        else status();
      }
    };
    status();
    window.addEventListener("online", status);
    window.addEventListener("offline", status);
    window.addEventListener(changed, status);
    window.addEventListener("gym-synced", success);
    document.addEventListener("visibilitychange", check);
    return () => {
      live = false;
      window.removeEventListener("online", status);
      window.removeEventListener("offline", status);
      window.removeEventListener(changed, status);
      window.removeEventListener("gym-synced", success);
      document.removeEventListener("visibilitychange", check);
    };
  }, [begin]);
  const en = kit?.lang === "en";
  async function refresh() {
    setError(false);
    setRefreshFailed(false);
    setRefreshing(true);
    try {
      await drain();
      await prepare(true);
    } catch {
      setRefreshFailed(true);
    } finally {
      setRefreshing(false);
    }
  }
  function discard(item: Opening) {
    if (
      item.local &&
      item.owner === owner() &&
      window.confirm(
        en
          ? "Discard this unfinished local workout?"
          : "Deze onafgewerkte training op dit toestel definitief verwijderen?",
      )
    ) {
      forget(item.owner, item.sessionId);
      notify();
    }
  }
  if (busy) return <p className="text-muted">GymApp…</p>;
  if (active && kit && active.owner === kit.owner)
    return (
      <LangProvider lang={kit.lang}>
        <UnitProvider unit={active.unit ?? "kg"}>
          <div className="fixed inset-0 z-10 flex flex-col bg-canvas">
            <WorkoutLogger
              key={active.sessionId}
              {...active}
              offlineKit={kit}
              editing={false}
              initialDuration={0}
            />
          </div>
        </UnitProvider>
      </LangProvider>
    );
  const pending = list.length > 0;
  const Icon = online ? Cloud : WifiOff;
  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-2">
        {online ? (
          <a
            href="/dashboard?wait=1"
            className="inline-flex min-h-11 items-center gap-2 font-semibold"
          >
            <ArrowLeft size={18} />
            {en ? "Today" : "Vandaag"}
          </a>
        ) : (
          <span className="inline-flex items-center gap-2 font-bold">
            <Dumbbell className="text-primary" size={22} /> GymApp
          </span>
        )}
        <span className="flex items-center gap-2 text-sm text-muted">
          <Icon size={16} />
          {online ? "Online" : "Offline"}
        </span>
      </div>
      <h1 className="mb-4 text-3xl font-bold">{en ? "Train offline" : "Offline trainen"}</h1>
      {slow && (
        <p role="status" className="card-flat mb-4 p-4 text-sm">
          {en
            ? "Your connection is slow. You can already start training here; it syncs by itself."
            : "Je verbinding is traag. Je kunt hier alvast trainen; alles synchroniseert vanzelf."}
        </p>
      )}
      {kit && (
        <OfflineControl account={kit.owner} open={sessions.length} waiting={list.length} en={en} />
      )}
      {kit && <PlanPhotos key={kit.owner} kit={kit} en={en} online={online} />}
      {error && (
        <p role="alert" className="mb-3 text-warning">
          {en
            ? "Check your connection and free storage."
            : "Controleer je verbinding en de vrije ruimte op je toestel."}
        </p>
      )}
      {saved && !pending && (
        <p role="status" className="mb-4 flex gap-2 text-success">
          <Check />
          {en ? "Workout synced" : "Training gesynchroniseerd"}
        </p>
      )}
      {pending && (
        <section className="card mb-5 p-4" aria-live="polite">
          <h2 className="flex items-center gap-2 font-bold">
            <CloudOff size={19} className="text-primary" />
            {en ? "Saved on this device" : "Op dit toestel bewaard"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {en
              ? "Syncs automatically when the app is online."
              : "Synchroniseert automatisch zodra de app weer online is."}
          </p>
          {list.map((j) => (
            <div key={j.receipt} className="mt-3 border-t border-line pt-3">
              <p className="font-semibold">{j.dayName}</p>
              <p className="text-sm text-muted">
                {new Date(j.performedAt).toLocaleDateString(en ? "en-GB" : "nl-BE")} ·{" "}
                {j.sets.length} {j.sets.length === 1 ? "set" : "sets"} ·{" "}
                {displayKg(volumeOf(j.sets), kit?.unit ?? "kg", 1).toLocaleString(
                  en ? "en-GB" : "nl-BE",
                )}{" "}
                {kit?.unit} ·{" "}
                {j.seconds < 60 ? j.seconds + " s" : Math.round(j.seconds / 60) + " min"}
              </p>
              <Backup job={j} en={en} />
              {j.problem === 409 ? (
                <>
                  <p className="mt-2 text-sm text-warning">
                    {en
                      ? "Session changed elsewhere. Keep a separate copy?"
                      : "Deze training is elders gewijzigd of verwijderd. Als aparte training bewaren?"}
                  </p>
                  <button
                    className="btn-ghost mt-2"
                    onClick={() => void saveSeparate(j).catch(() => setError(true))}
                  >
                    {en ? "Keep a copy" : "Apart bewaren"}
                  </button>
                </>
              ) : j.problem === 401 ? (
                <a href="/login" className="text-primary">
                  {en ? "Sign in again" : "Log opnieuw in"}
                </a>
              ) : j.problem && online ? (
                <p className="text-sm text-warning">
                  {en
                    ? "Not confirmed yet. Retrying automatically."
                    : "Nog geen bevestiging. GymApp probeert het opnieuw."}
                </p>
              ) : null}
            </div>
          ))}
          {online && (
            <button
              disabled={refreshing}
              onClick={refresh}
              className="mt-2 min-h-11 font-semibold text-primary"
            >
              {en ? "Sync now" : "Nu synchroniseren"}
            </button>
          )}
        </section>
      )}
      {!kit ? (
        <div className="card p-5">
          <p>
            {en
              ? "Open Today online once to download your training data."
              : "Open Vandaag één keer met internet om je trainingen en oefeningen op dit toestel te zetten."}
          </p>
          <a href="/dashboard" className="btn-primary mt-4">
            Naar Vandaag
          </a>
        </div>
      ) : (
        <>
          {sessions.map((item) => (
            <div key={item.sessionId} className="card mb-3 flex items-center gap-2 p-3">
              <a
                href={"/offline?resume=" + item.sessionId}
                className="flex min-w-0 flex-1 items-center gap-3 p-1"
              >
                <Play size={22} className="text-primary" />
                <div className="min-w-0 flex-1">
                  <span className="text-sm text-primary">{en ? "Resume" : "Hervatten"}</span>
                  <p className="truncate font-semibold">{item.dayName}</p>
                </div>
                <ChevronRight size={18} />
              </a>
              {item.local && (
                <button className="min-h-11 px-2 text-sm text-muted" onClick={() => discard(item)}>
                  {en ? "Discard" : "Verwijderen"}
                </button>
              )}
            </div>
          ))}
          <button
            onClick={() => begin(kit)}
            className="btn-primary flex w-full items-center justify-center gap-2 py-4"
          >
            <Dumbbell size={20} />
            {en ? "Start a free workout" : "Vrije training starten"}
          </button>
          {kit.plans.length > 0 && (
            <h2 className="mt-7 mb-3 text-xl font-bold">
              {en ? "Your training days" : "Je trainingsdagen"}
            </h2>
          )}
          {kit.plans.map((plan) => (
            <button
              key={plan.id}
              onClick={() => begin(kit, plan)}
              className="card mb-2 flex w-full items-center gap-3 p-4 text-left"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-muted">{plan.routine}</p>
                <p className="mt-0.5 font-bold">{plan.name}</p>
                <p className="mt-1 line-clamp-2 text-sm text-muted">
                  {plan.entries
                    .map((e) => kit.exercises.find((ex) => ex.id === e.exercise_id)?.name)
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <ChevronRight className="shrink-0 text-primary" size={20} />
            </button>
          ))}
          <Restore en={en} />
          {refreshFailed && (
            <p className="mt-3 text-sm text-warning" role="alert">
              {en
                ? "Refresh failed. Your saved plan is still available."
                : "Vernieuwen mislukt. Je bewaarde schema is nog beschikbaar."}
            </p>
          )}
          <div className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
            <span>
              {kit.exercises.length} {en ? "exercises" : "oefeningen"} ·{" "}
              {en ? "Last download" : "Laatst gedownload"}{" "}
              {new Date(kit.updated).toLocaleString(en ? "en-GB" : "nl-BE", {
                dateStyle: "short",
                timeStyle: "short",
              })}
            </span>
            {online && (
              <button
                disabled={refreshing}
                onClick={refresh}
                className="flex min-h-11 items-center gap-1 text-primary"
              >
                <RefreshCw className={refreshing ? "animate-spin" : ""} size={15} />
                {en ? "Refresh" : "Vernieuwen"}
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
