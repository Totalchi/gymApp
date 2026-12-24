"use client";
import { firstSet } from "@/lib/quality";
import { FeedbackList } from "./CoachTools";
import type { Note } from "@/lib/coaching";
import { usePhotoKit } from "./PlanPhotos";
import type { Snapshot } from "@/lib/program";
import {
  measureFields,
  isStandard,
  sideTotal,
  timed,
  special,
  type Measurement,
  type Mode,
} from "@/lib/measurement";
import {
  storedWeight,
  fromKg,
  displayKg,
  toKg,
  unitLabel,
  type WeightUnit,
  weightRow,
} from "@/lib/units";

import { useEffect, useRef, useState } from "react";
import {
  owner as currentOwner,
  kitForDevice,
  remember,
  forget,
  enqueue,
  drain,
  background,
  queued,
  upload,
} from "@/lib/device";
import type { Job, Kit } from "@/lib/offlineTraining";
import { useRouter } from "next/navigation";
import {
  Link2,
  ArrowLeft,
  Calculator,
  ChevronDown,
  CircleCheck,
  Cloud,
  CloudOff,
  Dumbbell,
  Ellipsis,
  Pause,
  Play,
  Timer,
  RotateCcw,
  ZoomIn,
} from "lucide-react";
import { ScreenLock } from "./ScreenLock";
import { afterSet, moveLift, roundsOf, runs, supersetTags } from "@/lib/supersets";
import { validPerformedSet, volumeOf } from "@/lib/training";
import Image from "next/image";
import Link from "next/link";
import { autosaveWorkout, saveWorkout } from "@/app/workout/actions";
import { openDb } from "@/lib/supabase/lazy";
import { useUnit } from "@/components/UnitProvider";
import { useT, useLang } from "@/components/LangProvider";
import { ShortSession } from "./ShortSession";
import { PlateCalculator } from "@/components/PlateCalculator";
import { ExercisePicker } from "@/components/ExercisePicker";
import { ExerciseDetailModal } from "@/components/ExerciseDetailModal";
import { LiftTools, type LiftPrefs } from "./LiftTools";
import { swapRows, copyForward, elapsedSeconds } from "@/lib/liftTools";
import type { SetType, Exercise } from "@/lib/types";
import { SetEditor } from "./SetEditor";
import { extraSet, seedUntouched, type SetRow } from "@/lib/setEntry";

interface Group {
  exerciseId: string;
  name: string;
  image: string | null;
  restSeconds: number | null;
  targetRir?: number | null;
  instruction?: string;
  superset?: number | null;
  previous: { weight: number | null; reps: number | null }[];
  planned?: number;
  unilateral: boolean;
  repTarget: string | null;
  sets: SetRow[];
}

export interface LoggerInitialGroup {
  exerciseId: string;
  name: string;
  image: string | null;
  restSeconds: number | null;
  targetRir?: number | null;
  instruction?: string;
  superset?: number | null;
  previous: { weight: number | null; reps: number | null }[];
  planned?: number;
  unilateral?: boolean;
  repTarget?: string | null;
  sets: (Measurement & {
    reps: number | null;
    weight: number | null;
    kg?: number | null;
    maxKg?: number | null;
    source?: WeightUnit | null;
    oneRm: number | null;
    rir: number | null;
    setType: SetType;
    completed: boolean;
  })[];
}

function num(s: string): number | null {
  const v = parseFloat(s.replace(",", "."));
  return Number.isFinite(v) ? v : null;
}

/** Zet de logger-state om naar rijen voor de database. */
function flattenGroups(groups: Group[], unit: WeightUnit) {
  return groups.flatMap((g, gi) =>
    g.sets.map((s, idx) => ({
      exercise_id: g.exerciseId,
      exercise_name: g.name,
      set_number: idx + 1,
      ...measureFields(s),
      reps: s.measurement === "sides" ? sideTotal(s) : timed(s) ? null : num(s.reps),
      weight: timed(s) ? null : storedWeight(num(s.weight), unit, s.kg),
      input_unit:
        s.completed && s.kg != null && fromKg(s.kg, unit) === num(s.weight) && s.source
          ? s.source
          : unit,
      one_rep_max: !isStandard(s) ? null : storedWeight(num(s.oneRm), unit, s.maxKg),
      rir: timed(s) ? null : num(s.rir),
      set_type: s.setType,
      completed: s.completed,
      unilateral: isStandard(s) && g.unilateral,
      position: gi,
    })),
  );
}

/** Ruim oude workout-drafts op (ouder dan 7 dagen). */
function purgeOldDrafts() {
  try {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (!key?.startsWith("gymapp-workout-draft-")) continue;
      try {
        const at = (JSON.parse(localStorage.getItem(key) ?? "{}") as { at?: number }).at;
        if ((!at || at < cutoff) && JSON.parse(localStorage.getItem(key) ?? "{}").editing)
          localStorage.removeItem(key);
      } catch {
        localStorage.removeItem(key);
      }
    }
  } catch {}
}

function fmtTime(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function WorkoutLogger({
  coachTips = [],
  sessionId,
  owner,
  offlineKit,
  targets,
  dayId,
  routineId,
  local = false,
  dayName,
  initialGroups,
  initialNotes,
  editing,
  initialDuration,
  performedAt,
}: {
  coachTips?: Note[];
  sessionId: string;
  owner: string;
  offlineKit?: Kit;
  local?: boolean;
  targets?: Snapshot;
  dayId?: string;
  routineId?: string;
  dayName: string;
  initialGroups: LoggerInitialGroup[];
  initialNotes: string;
  editing: boolean;
  initialDuration: number;
  performedAt: string;
}) {
  const en = useLang() === "en";
  const [disconnected, setDisconnected] = useState(false);
  const [backup, setBackup] = useState<Kit>();
  const cached = usePhotoKit(offlineKit ?? (disconnected ? backup : undefined));
  const thumbnail = (g: Group) =>
    cached ? cached.exercises.find((ex) => ex.id === g.exerciseId)?.image_urls[0] : g.image;
  useEffect(() => {
    function status() {
      setDisconnected(!navigator.onLine);
      if (!navigator.onLine)
        void kitForDevice()
          .then((k) => {
            if (k?.owner === owner) setBackup(k);
          })
          .catch(() => {});
    }
    status();
    window.addEventListener("offline", status);
    window.addEventListener("online", status);
    return () => {
      window.removeEventListener("offline", status);
      window.removeEventListener("online", status);
    };
  }, [owner]);
  const [groups, setGroups] = useState<Group[]>(() =>
    initialGroups.map((g) => ({
      exerciseId: g.exerciseId,
      name: g.name,
      image: g.image,
      restSeconds: g.restSeconds ?? null,
      targetRir: g.targetRir,
      instruction: g.instruction,
      superset: g.superset,
      previous: g.previous,
      planned: g.planned,
      unilateral: g.unilateral ?? false,
      repTarget: g.repTarget ?? null,
      sets: g.sets.map((s) => ({
        ...measureFields(s),
        reps: !special(s) && s.reps != null ? String(s.reps) : "",
        kg: s.kg,
        maxKg: s.maxKg,
        source: s.source,
        weight: s.weight != null ? String(s.weight) : "",
        oneRm: s.oneRm != null ? String(s.oneRm) : "",
        rir: s.rir != null ? String(s.rir) : "",
        setType: s.setType ?? "normal",
        completed: s.completed ?? false,
      })),
    })),
  );
  const [notes, setNotes] = useState(initialNotes);
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [duration, setDuration] = useState("");
  const [failed, setFailed] = useState(false);
  const [undo, setUndo] = useState<Group[] | null>(null);
  const review = useRef<HTMLDialogElement>(null);
  const [showPlates, setShowPlates] = useState(false);
  const [plateTarget, setPlateTarget] = useState<{ gi: number; si: number } | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [jumpTo, setJumpTo] = useState<number | null>(null);
  useEffect(() => {
    try {
      setAutoScroll(localStorage.getItem("gymapp-auto-scroll") !== "off");
    } catch {}
  }, []);
  const [focus, setFocus] = useState(false);
  const [focused, setFocused] = useState(0);
  function goTo(index: number) {
    setFocused(index);
    if (focus) {
      requestAnimationFrame(() =>
        document.getElementById("lift-" + index)?.scrollIntoView({ block: "nearest" }),
      );
      return;
    }
    document.getElementById("lift-" + index)?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  const [showAdd, setShowAdd] = useState(false);
  const [swapIdx, setSwapIdx] = useState<number | null>(null);
  const [detailEx, setDetailEx] = useState<Exercise | null>(null);
  // Oefening-menu (⋯): verplaatsen, wisselen, verwijderen — ook mid-workout.
  const [menuIdx, setMenuIdx] = useState<number | null>(null);
  const [confirmRemoveIdx, setConfirmRemoveIdx] = useState<number | null>(null);

  function closeMenu() {
    setMenuIdx(null);
    setConfirmRemoveIdx(null);
  }

  function moveGroup(gi: number, dir: -1 | 1) {
    setUndo(null);
    setPlateTarget(null);
    setJumpTo(null);
    const moved = moveLift(groups, gi, dir);
    if (moved) {
      setGroups(moved.groups);
      setFocused(moved.index);
    }
    closeMenu();
  }

  function removeGroup(gi: number) {
    setUndo(groups);
    setPlateTarget(null);
    setJumpTo(null);
    setGroups((prev) => prev.filter((_, i) => i !== gi));
    closeMenu();
  }

  // Haal de volledige oefening op (foto's + uitleg) en toon de popup.
  async function openDetail(exerciseId: string) {
    if (cached) {
      setDetailEx(cached.exercises.find((ex) => ex.id === exerciseId) ?? null);
      return;
    }
    const data = await openDb()
      .then((db) => db.from("exercises").select("*").eq("id", exerciseId).maybeSingle())
      .then((res) => res.data)
      .catch(() => null);
    if (data) setDetailEx(data as Exercise);
  }

  function swapExercise(ex: Exercise) {
    if (swapIdx === null) return;
    const source = groups[swapIdx];
    setSwapIdx(null);
    if (!source || source.exerciseId === ex.id) return;
    const { kept, remaining } = swapRows(source.sets);
    const blocks: Group[] = kept.length ? [{ ...source, sets: kept }] : [];
    const index = swapIdx + blocks.length;
    blocks.push({
      exerciseId: ex.id,
      name: ex.name,
      image: cached ? null : (ex.image_urls?.[0] ?? null),
      restSeconds: source.restSeconds,
      previous: [],
      unilateral: false,
      repTarget: source.repTarget,
      superset: kept.length ? null : source.superset,
      sets: remaining,
    });
    setUndo(groups);
    setPlateTarget(null);
    setJumpTo(index);
    setGroups([...groups.slice(0, swapIdx), ...blocks, ...groups.slice(swapIdx + 1)]);
    setFocused(index);
    requestAnimationFrame(() => goTo(index));
    void loadPrevious(ex.id);
  }

  // Also make previous values available in a free workout, without
  // overwriting any inputs while the request is in flight.
  async function loadPrevious(exerciseId: string, untouched?: SetRow) {
    if (cached) {
      const previous = Object.hasOwn(cached.previous, exerciseId)
        ? cached.previous[exerciseId].map((p) => ({
            ...p,
            weight: fromKg(p.kg ?? toKg(p.weight, cached.unit), unit),
          }))
        : [];
      // addExercise appends the new row after starting this lookup.
      await Promise.resolve();
      setGroups((prev) =>
        prev.map((g) =>
          g.exerciseId === exerciseId
            ? {
                ...g,
                previous: previous.filter(isStandard),
                sets:
                  untouched && g.sets[0] === untouched
                    ? seedUntouched(g.sets, previous[0])
                    : g.sets,
              }
            : g,
        ),
      );
      return;
    }
    const supabase = await openDb().catch(() => null);
    if (!supabase) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from("workout_sessions")
      .select(
        "workout_sets!inner(weight,reps,set_number,measurement,elapsed_s,distance_m,left_reps,right_reps)",
      )
      .eq("user_id", user.id)
      .not("completed_at", "is", null)
      .lt("performed_at", performedAt)
      .eq("workout_sets.exercise_id", exerciseId)
      .eq("workout_sets.completed", true)
      .neq("workout_sets.set_type", "warmup")
      .order("performed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!data || finishing.current) return;
    const previous = data.workout_sets
      .map((s) => ({ ...weightRow(s, unit), kg: s.weight }))
      .sort((a, b) => a.set_number - b.set_number);
    setGroups((prev) =>
      prev.map((g) =>
        g.exerciseId === exerciseId
          ? {
              ...g,
              previous: previous.filter(isStandard),
              sets:
                untouched && g.sets[0] === untouched ? seedUntouched(g.sets, previous[0]) : g.sets,
            }
          : g,
      ),
    );
  }

  function addExercise(ex: Exercise) {
    const row = extraSet([]);
    void loadPrevious(ex.id, row);
    const index = groups.length;
    setPlateTarget(null);
    setJumpTo(index);
    requestAnimationFrame(() => goTo(index));
    setUndo(null);
    setGroups((prev) => [
      ...prev,
      {
        exerciseId: ex.id,
        name: ex.name,
        image: cached ? null : (ex.image_urls?.[0] ?? null),
        restSeconds: null,
        previous: [],

        unilateral: false,
        repTarget: null,
        sets: [row],
      },
    ]);
  }
  const unit = useUnit();
  const [prefs, setPrefs] = useState<Record<string, LiftPrefs>>({});
  const [defaultStep, setDefaultStep] = useState(unit === "kg" ? 2.5 : 5);
  const prefsKey = "gym-lifts:" + owner + ":" + unit;
  const [prefsError, setPrefsError] = useState(false);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem("gymapp-step-" + unit));
      const options = unit === "kg" ? [0.5, 1, 1.25, 2.5, 5, 10] : [1, 2.5, 5, 10, 20];
      setDefaultStep(options.includes(saved) ? saved : unit === "kg" ? 2.5 : 5);
      setPrefs(JSON.parse(localStorage.getItem(prefsKey) ?? "{}") ?? {});
    } catch {
      setPrefsError(true);
    }
  }, [prefsKey, unit]);
  function changePrefs(id: string, patch: LiftPrefs) {
    const value = { ...prefs, [id]: { ...prefs[id], ...patch } };
    setPrefs(value);
    try {
      localStorage.setItem(prefsKey, JSON.stringify(value));
      setPrefsError(false);
    } catch {
      setPrefsError(true);
    }
  }
  function changeRows(gi: number, sets: SetRow[]) {
    setUndo(groups);
    setPlateTarget(null);
    setGroups(groups.map((g, i) => (gi === i ? { ...g, sets } : g)));
  }
  const t = useT();

  // ---- Draft: niets kwijtraken als de app mid-workout wordt weggegooid ----
  // Elke wijziging gaat meteen naar localStorage en (met een korte vertraging)
  // naar de server. Bij het heropenen van de sessie wordt de draft hersteld.
  const draftKey = `gymapp-workout-draft-${sessionId}`;
  const [sync, setSync] = useState<"saved" | "saving" | "retry" | "local">("saved");
  const [ready, setReady] = useState(false);
  const [localError, setLocalError] = useState(false);
  const initial = useRef({ groups, notes });
  const dirty = useRef(false);
  const saving = useRef<Promise<void> | null>(null);
  const finishing = useRef(false);
  const latest = useRef({ groups, notes });
  const revision = useRef(0);
  const startKey = `gymapp-workout-start-${sessionId}`;
  const startMs = useRef(Date.parse(performedAt));
  const [elapsed, setElapsed] = useState(initialDuration);
  const pauseKey = "gym-pause:" + owner + ":" + sessionId;
  const pause = useRef<{ total: number; at: number | null }>({ total: 0, at: null });
  const [paused, setPaused] = useState(false);
  function toggleClock() {
    const now = Date.now(),
      p = pause.current;
    pause.current =
      p.at === null ? { ...p, at: now } : { total: p.total + Math.max(0, now - p.at), at: null };
    setPaused(pause.current.at !== null);
    try {
      localStorage.setItem(pauseKey, JSON.stringify(pause.current));
    } catch {
      setLocalError(true);
    }
  }

  useEffect(() => {
    try {
      purgeOldDrafts();
      const p = JSON.parse(localStorage.getItem(pauseKey) ?? "null");
      if (!editing && p && Number.isFinite(p.total) && (p.at === null || Number.isFinite(p.at))) {
        pause.current = p;
        setPaused(p.at !== null);
      }
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw);
        if (Array.isArray(draft.groups) && Boolean(draft.editing) === editing) {
          const old = unitLabel(draft.unit);
          const convert = (v: string, original?: number | null) =>
            String(fromKg(storedWeight(num(v), old, original), unit) ?? "");
          setGroups(
            old === unit
              ? draft.groups
              : draft.groups.map((g: Group) => ({
                  ...g,
                  previous: g.previous.map((p) => ({
                    ...p,
                    weight: fromKg(toKg(p.weight, old), unit),
                  })),
                  sets: g.sets.map((s) => ({
                    ...s,
                    weight: convert(s.weight, s.kg),
                    oneRm: convert(s.oneRm, s.maxKg),
                  })),
                })),
          );
          setNotes(draft.notes ?? "");
        }
      }
      const start = Number(localStorage.getItem(startKey));
      if (start > 0 && start <= Date.now()) startMs.current = start;
    } catch {
      setLocalError(true);
    }
    setReady(true);
    if (editing) return;
    function tick() {
      setElapsed(
        elapsedSeconds(startMs.current, pause.current.total, pause.current.at, Date.now()),
      );
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [draftKey, editing, startKey, pauseKey, unit]);

  useEffect(() => {
    if (editing || offlineKit || owner !== currentOwner()) return;
    void queued()
      .then((list) => {
        if (list.some((j) => j.sessionId === sessionId)) {
          location.replace("/offline");
          return;
        }
        if (!finishing.current)
          remember({
            unit,
            owner,
            local,
            sessionId,
            dayName,
            performedAt,
            initialGroups,
            initialNotes,
          });
      })
      .catch(() => {});
  }, [
    editing,
    offlineKit,
    owner,
    local,
    sessionId,
    dayName,
    performedAt,
    initialGroups,
    initialNotes,
    unit,
  ]);
  function flush() {
    if (local || !navigator.onLine || currentOwner() !== owner) return;
    if (!dirty.current || saving.current || finishing.current || editing) return;
    const generation = revision.current;
    const snapshot = latest.current;
    setSync("saving");
    saving.current = autosaveWorkout(
      sessionId,
      flattenGroups(snapshot.groups, unit),
      snapshot.notes,
    )
      .then(() => {
        if (generation !== revision.current || finishing.current) return;
        dirty.current = false;
        try {
          // Keep the last confirmed state for a cold offline restart.
          remember({
            unit,
            owner,
            local,
            sessionId,
            dayName,
            performedAt,
            initialNotes: snapshot.notes,
            initialGroups: snapshot.groups.map((g) => ({
              ...g,
              sets: g.sets.map((row) => ({
                ...row,
                weight: num(row.weight),
                oneRm: num(row.oneRm),
                reps: num(row.reps),
                rir: num(row.rir),
              })),
            })),
          });
          localStorage.removeItem(draftKey);
        } catch {}
        setSync("saved");
      })
      .catch(() => {
        setSync("retry");
      })
      .finally(() => {
        saving.current = null;
        if (generation !== revision.current) flush();
      });
  }

  useEffect(() => {
    if (
      !ready ||
      (revision.current === 0 &&
        groups === initial.current.groups &&
        notes === initial.current.notes)
    )
      return;
    latest.current = { groups, notes };
    revision.current++;
    dirty.current = true;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({ groups, notes, editing, unit, at: Date.now() }),
      );
      setLocalError(false);
    } catch {
      setLocalError(true);
    }
    setSync(editing || local ? "local" : "saving");
    if (editing || local) return;
    const id = setTimeout(flush, 1500);
    return () => clearTimeout(id);
    // Session and edit mode are immutable for this keyed logger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, groups, notes, draftKey, editing, unit]);

  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "hidden") flush();
      else if (currentOwner() !== owner) location.reload();
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", flush);
    const retry = setInterval(flush, 30000);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", flush);
      clearInterval(retry);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Rusttimer (timestamp-gebaseerd zodat het klopt na vergrendelen) ----
  const [restDuration, setRestDuration] = useState(120);
  const restKey = "gymapp-rest-" + sessionId;
  useEffect(() => {
    try {
      const preference = localStorage.getItem("gymapp-rest-duration");
      if (preference && [0, 60, 90, 120, 150, 180, 240].includes(Number(preference)))
        setRestDuration(Number(preference));
      const end = Number(localStorage.getItem(restKey));
      if (end > Date.now() && !editing) {
        endsAtRef.current = end;
        setRestLeft(Math.ceil((end - Date.now()) / 1000));
        startTicking();
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restKey, editing]);
  function rememberRest() {
    try {
      if (endsAtRef.current) localStorage.setItem(restKey, String(endsAtRef.current));
      else localStorage.removeItem(restKey);
    } catch {}
  }
  const [restLeft, setRestLeft] = useState<number | null>(null); // null = geen timer
  const [pilot, setPilot] = useState(false);
  useEffect(() => {
    try {
      setPilot(localStorage.getItem("gym-pilot-timer") === "yes");
    } catch {}
  }, []);
  const [restPaused, setRestPaused] = useState(false);
  const endsAtRef = useRef<number | null>(null); // tijdstip (ms) waarop de rust om is
  const pausedLeftRef = useRef<number | null>(null);
  const firedRef = useRef(false); // piep al afgespeeld?
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRef = useRef<AudioContext | null>(null);

  // Audio ontgrendelen tijdens een gebruikersactie (vereist op iOS).
  function ensureAudio() {
    try {
      if (!audioRef.current) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioRef.current = new Ctx();
      }
      const ctx = audioRef.current!;
      if (ctx.state === "suspended") void ctx.resume();
      // Stil buffertje om de audio-uitvoer te ontgrendelen.
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.start(0);
    } catch {}
  }

  // Drie korte piepjes + trilling als de rust om is.
  const signals = useRef({ sound: true, vibrate: true });
  const [feedback, setFeedback] = useState(signals.current);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("gym-signals") ?? "null");
      if (stored) {
        signals.current = stored;
        setFeedback(stored);
      }
    } catch {}
  }, []);
  function signal(key: "sound" | "vibrate") {
    const value = { ...feedback, [key]: !feedback[key] };
    signals.current = value;
    setFeedback(value);
    if (value.sound) ensureAudio();
    try {
      localStorage.setItem("gym-signals", JSON.stringify(value));
    } catch {}
  }
  function playDone() {
    const ctx = audioRef.current;
    if (ctx && signals.current.sound) {
      try {
        if (ctx.state === "suspended") void ctx.resume();
        const beep = (delay: number, freq: number) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.connect(g);
          g.connect(ctx.destination);
          o.type = "sine";
          o.frequency.value = freq;
          const start = ctx.currentTime + delay;
          g.gain.setValueAtTime(0.0001, start);
          g.gain.exponentialRampToValueAtTime(0.5, start + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
          o.start(start);
          o.stop(start + 0.32);
        };
        beep(0, 880);
        beep(0.35, 880);
        beep(0.7, 1320);
      } catch {}
    }
    try {
      if (signals.current.vibrate) navigator.vibrate?.([300, 120, 300]);
    } catch {}
  }

  function clearTick() {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
  }

  function finishRest() {
    if (firedRef.current) return;
    firedRef.current = true;
    clearTick();
    endsAtRef.current = null;
    rememberRest();
    setRestLeft(0);
    playDone();
    window.setTimeout(() => setRestLeft((v) => (v === 0 ? null : v)), 1500);
  }

  function startTicking() {
    rememberRest();
    clearTick();
    tickRef.current = setInterval(() => {
      if (endsAtRef.current == null) return;
      const left = Math.round((endsAtRef.current - Date.now()) / 1000);
      if (left <= 0) finishRest();
      else setRestLeft(left);
    }, 250);
  }

  function startRest(seconds: number) {
    const dur = seconds && seconds > 0 ? seconds : restDuration;
    ensureAudio();
    firedRef.current = false;
    pausedLeftRef.current = null;
    setRestPaused(false);
    endsAtRef.current = Date.now() + dur * 1000;
    setRestLeft(dur);
    startTicking();
  }

  function pauseRest() {
    if (endsAtRef.current == null) return;
    pausedLeftRef.current = Math.max(0, Math.round((endsAtRef.current - Date.now()) / 1000));
    endsAtRef.current = null;
    rememberRest();
    setRestPaused(true);
    setRestLeft(pausedLeftRef.current);
    clearTick();
  }

  function resumeRest() {
    const left = pausedLeftRef.current ?? 0;
    endsAtRef.current = Date.now() + left * 1000;
    pausedLeftRef.current = null;
    setRestPaused(false);
    startTicking();
  }

  function adjustRest(delta: number) {
    if (restPaused) {
      pausedLeftRef.current = Math.max(0, (pausedLeftRef.current ?? 0) + delta);
      setRestLeft(pausedLeftRef.current);
    } else if (endsAtRef.current != null) {
      endsAtRef.current = Math.max(Date.now(), endsAtRef.current + delta * 1000);
      rememberRest();
      setRestLeft(Math.max(0, Math.round((endsAtRef.current - Date.now()) / 1000)));
    }
  }

  function stopRest() {
    clearTick();
    endsAtRef.current = null;
    rememberRest();
    pausedLeftRef.current = null;
    firedRef.current = true;
    setRestPaused(false);
    setRestLeft(null);
  }

  // Bij terugkeer naar het scherm: bijwerken en alsnog piepen als de rust voorbij is.
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState !== "visible") return;
      if (endsAtRef.current == null) return;
      const left = Math.round((endsAtRef.current - Date.now()) / 1000);
      if (left <= 0) finishRest();
      else setRestLeft(left);
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
    // finishRest is bewust stabiel; opnieuw binden is niet nodig.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => clearTick(), []);

  function patchSet(gi: number, si: number, patch: Partial<SetRow>) {
    setUndo(null);
    setGroups((prev) =>
      prev.map((g, i) =>
        i !== gi ? g : { ...g, sets: g.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) },
      ),
    );
  }

  function afterCompletion(snapshot: Group[], gi: number, si: number) {
    setPlateTarget(null);
    if (editing) return;
    try {
      if (signals.current.vibrate) navigator.vibrate?.(18);
    } catch {}
    const step = afterSet(snapshot, gi, si);
    if (focus) {
      const another = snapshot.findIndex((g, i) =>
        g.sets.some((s, j) => !s.completed && (i !== gi || j !== si)),
      );
      const here = snapshot[gi].sets.some((s, j) => !s.completed && si !== j);
      setFocused(step.target >= 0 ? step.target : here || another < 0 ? gi : another);
    }
    setJumpTo(step.target >= 0 ? step.target : null);
    if (step.rest && restDuration > 0) startRest(snapshot[gi].restSeconds ?? restDuration);
    else stopRest();
    if (autoScroll && step.target >= 0 && step.target !== gi) {
      requestAnimationFrame(() => goTo(step.target));
    } else if (step.target === gi || step.target < 0) {
      const upcoming = snapshot[gi].sets.findIndex((s, j) => !s.completed && si !== j);
      if (upcoming >= 0)
        requestAnimationFrame(() =>
          document
            .getElementById("entry-" + gi + "-" + upcoming)
            ?.scrollIntoView({ block: "nearest" }),
        );
    }
  }

  function switchMode(gi: number, si: number, mode: Mode) {
    const original = groups[gi].sets[si];
    if (!original || original.completed) return;
    const updated = groups[gi].sets.map((r, j) => {
      if (j !== si) return r;
      const clearWeight =
        timed({ measurement: mode }) || r.measurement === "assisted" || mode === "assisted";
      const reps = Number(r.reps) || null;
      return {
        ...r,
        ...measureFields({ measurement: mode }),
        oneRm: "",
        maxKg: null,
        rir: "",
        weight: clearWeight ? "" : r.weight,
        kg: clearWeight ? null : r.kg,
        reps: special({ measurement: mode }) ? "" : r.reps,
        left_reps: mode === "sides" ? reps : null,
        right_reps: mode === "sides" ? reps : null,
      };
    });
    changeRows(gi, updated);
  }
  function toggleComplete(gi: number, si: number) {
    const row = groups[gi].sets[si];
    if (!row.completed && !validPerformedSet(flattenGroups([groups[gi]], unit)[si])) return false;
    patchSet(gi, si, { completed: !row.completed });
    if (!row.completed) afterCompletion(groups, gi, si);
    else {
      setJumpTo(null);
      stopRest();
    }
    return true;
  }

  function addSet(gi: number, repeat = false, delta = 0) {
    const rows = groups[gi].sets;
    const last = rows.at(-1);
    if (
      repeat &&
      (!last ||
        last.setType !== "normal" ||
        rows.some((s) => !s.completed) ||
        (special(last)
          ? delta !== 0
          : !validPerformedSet({
              ...last,
              reps: Number(last.reps) + delta,
              weight: num(last.weight),
              rir: null,
            })))
    )
      return;
    const nextRow = { ...extraSet(rows), completed: repeat };
    if (repeat && last) {
      if (!special(last)) nextRow.reps = String(Number(last.reps) + delta);
      nextRow.kg = last.kg;
      nextRow.source = last.source;
      nextRow.maxKg = last.maxKg;
    }
    const updated = groups.map((g, i) => (i === gi ? { ...g, sets: [...rows, nextRow] } : g));
    setUndo(repeat ? groups : null);
    setGroups(updated);
    if (repeat) afterCompletion(updated, gi, rows.length);
    else {
      setPlateTarget({ gi, si: rows.length });
      setJumpTo(gi);
    }
  }

  function removeSet(gi: number, si: number) {
    setUndo(groups);
    setPlateTarget(null);
    setJumpTo(null);
    setGroups((prev) =>
      prev.map((g, i) => (i !== gi ? g : { ...g, sets: g.sets.filter((_, j) => j !== si) })),
    );
  }

  // Voeg een warmup-set toe bovenaan (telt niet mee in records/1RM).
  function addWarmup(gi: number) {
    setPlateTarget(null);
    setUndo(null);
    setGroups((prev) =>
      prev.map((g, i) => {
        if (i !== gi) return g;
        const firstWorking = g.sets.find((s) => s.setType !== "warmup" && num(s.weight));
        const w = firstWorking ? num(firstWorking.weight) : null;
        const warm = w ? String(Math.round(w * 0.5 * 2) / 2) : "";
        return {
          ...g,
          sets: [
            { reps: "", weight: warm, oneRm: "", rir: "", setType: "warmup", completed: false },
            ...g.sets,
          ],
        };
      }),
    );
  }

  const logged = flattenGroups(groups, unit).filter((s) => s.completed);
  const completedCount = logged.length;
  const valid = completedCount > 0 && logged.every(validPerformedSet);
  const durationOk =
    !duration || (+duration > 0 && Number.isInteger(+duration) && +duration <= 1440);
  const volume = displayKg(volumeOf(logged), unit, 1);
  const workVolume = displayKg(volumeOf(logged.filter((s) => s.set_type !== "warmup")), unit, 1);
  const next =
    jumpTo != null && groups[jumpTo]?.sets.some((s) => !s.completed)
      ? jumpTo
      : groups.findIndex((g) => g.sets.some((s) => !s.completed));
  const blocks = runs(groups);
  const tags = supersetTags(groups);
  const shown = Math.min(focused, groups.length - 1);
  const plateGroup = plateTarget ? groups[plateTarget.gi] : undefined;
  const plateSet = plateTarget ? plateGroup?.sets[plateTarget.si] : undefined;
  function openPlates() {
    if (!plateSet || plateSet.completed) {
      const si = groups[next]?.sets.findIndex((s) => !s.completed);
      setPlateTarget(next >= 0 && si >= 0 ? { gi: next, si } : null);
    }
    setShowPlates(true);
  }

  const receipt = useRef<string>("");
  async function stopWorkout() {
    if (!valid || !durationOk || finishing.current) return;
    finishing.current = true;
    setPending(true);
    setFailed(false);
    try {
      const seconds = duration ? +duration * 60 : elapsed;
      if (editing) {
        await saveWorkout(sessionId, logged, notes, seconds, true);
      } else {
        if (currentOwner() !== owner) throw Error("Account changed");
        receipt.current ||= crypto.randomUUID();
        const job: Job = {
          owner,
          sessionId,
          dayId,
          routineId,
          dayName,
          local,
          performedAt,
          finished: new Date().toISOString(),
          targets,
          receipt: receipt.current,
          sets: logged,
          notes,
          seconds,
        };
        // Once finished, the database rejects late autosaves under the same row lock.
        // Persist before attempting delivery, including on unreliable mobile networks.
        let stored = false;
        try {
          await enqueue(job);
          stored = true;
        } catch {
          if (!navigator.onLine || (await upload(job)) !== 200) throw Error("Unable to save");
        }
        dirty.current = false;
        stopRest();
        if (stored) {
          if (navigator.onLine) await drain().catch(() => {});
          if (
            currentOwner() !== owner ||
            !navigator.onLine ||
            (await queued()).some((j) => j.sessionId === sessionId)
          ) {
            void background();
            location.replace("/offline");
            return;
          }
        }
        try {
          forget(owner, sessionId);
        } catch {}
        if (offlineKit) {
          location.replace("/workout/" + sessionId + "/done?finished=1");
          return;
        }
      }
      dirty.current = false;
      stopRest();
      try {
        localStorage.removeItem(startKey);
        localStorage.removeItem(draftKey);
      } catch {}
      router.replace("/workout/" + sessionId + "/done" + (editing ? "" : "?finished=1"));
    } catch {
      finishing.current = false;
      setFailed(true);
      setPending(false);
    }
  }

  const firstMeasured = useRef(false);
  useEffect(() => {
    if (firstMeasured.current || !document.querySelector(".logger .set-editor")) return;
    const frame = requestAnimationFrame(() => {
      firstMeasured.current = true;
      firstSet();
    });
    return () => cancelAnimationFrame(frame);
  }, [groups]);
  const totalSets = groups.reduce((n, g) => n + g.sets.length, 0);

  function renderLift(gi: number) {
    const g = groups[gi];
    return (
      <section
        hidden={focus && gi !== shown}
        key={g.exerciseId + gi}
        id={`lift-${gi}`}
        className={`card scroll-mt-3 ${focus ? "lift-focus" : ""} ${next === gi ? "border-primary/50" : ""}`}
      >
        <header className="flex items-center gap-2 border-b border-line px-3 py-3">
          <button
            type="button"
            onClick={() => openDetail(g.exerciseId)}
            title={t("wk.viewExercise")}
            className="group relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-line transition hover:ring-primary"
          >
            {thumbnail(g) ? (
              <>
                <Image
                  src={thumbnail(g)!}
                  unoptimized={!!cached}
                  alt={g.name}
                  fill
                  sizes="40px"
                  className="object-cover"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-transparent transition group-hover:bg-black/40 group-hover:text-white">
                  <ZoomIn size={18} />
                </span>
              </>
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Dumbbell className="text-slate-700" size={22} />
              </div>
            )}
          </button>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => openDetail(g.exerciseId)}
              className="block max-w-full break-words text-left font-semibold hover:text-primary"
            >
              {tags[gi] && (
                <span className="mr-1.5 inline-block rounded-md bg-superset/15 px-1.5 text-xs font-bold leading-5 text-superset">
                  {tags[gi]}
                </span>
              )}
              {g.name}
            </button>
            {g.unilateral && g.sets.some(isStandard) && (
              <span className="text-[11px] font-medium text-warning">{t("wk.perSide")}</span>
            )}
          </div>
          {g.sets.length > 0 && g.sets.every((s) => s.completed) && (
            <span
              title={t("wk.exerciseDone")}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success/15 text-xs font-bold text-success ring-1 ring-success/30"
            >
              ✓
            </span>
          )}
          <button
            type="button"
            onClick={() => startRest(g.restSeconds ?? (restDuration || 120))}
            title={t("wk.startRest")}
            className="flex shrink-0 items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-primary hover:text-primary"
          >
            <Timer size={14} /> {fmtTime(g.restSeconds ?? (restDuration || 120))}
          </button>
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setConfirmRemoveIdx(null);
                setMenuIdx(menuIdx === gi ? null : gi);
              }}
              title={t("wk.exerciseMenu")}
              className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-bold text-muted transition hover:border-primary hover:text-primary"
            >
              <Ellipsis size={18} />
            </button>
            {menuIdx === gi && (
              <>
                <div className="fixed inset-0 z-20" onClick={closeMenu} />
                <div className="absolute right-0 top-full z-30 mt-1 w-52 card p-1 text-sm shadow-[var(--shadow-lg)]">
                  <button
                    type="button"
                    disabled={!moveLift(groups, gi, -1)}
                    onClick={() => moveGroup(gi, -1)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left transition hover:bg-surface2 disabled:opacity-40"
                  >
                    ↑ {t("wk.moveUp")}
                  </button>
                  <button
                    type="button"
                    disabled={!moveLift(groups, gi, 1)}
                    onClick={() => moveGroup(gi, 1)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left transition hover:bg-surface2 disabled:opacity-40"
                  >
                    ↓ {t("wk.moveDown")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSwapIdx(gi);
                      closeMenu();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left transition hover:bg-surface2"
                  >
                    ↔ {t("wk.swap")}
                    {g.sets.some((s) => s.completed) && (
                      <span className="mt-1 block text-xs text-muted">
                        {en ? "Logged sets stay here" : "Afgevinkte sets blijven staan"}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      confirmRemoveIdx === gi ? removeGroup(gi) : setConfirmRemoveIdx(gi)
                    }
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left font-medium transition ${
                      confirmRemoveIdx === gi
                        ? "bg-danger/15 text-danger"
                        : "text-danger hover:bg-danger/10"
                    }`}
                  >
                    ✕ {confirmRemoveIdx === gi ? t("wk.confirmRemove") : t("wk.removeExercise")}
                  </button>
                </div>
              </>
            )}
          </div>
        </header>
        {coachTips.some((n) => n.exercise_id === g.exerciseId) && (
          <details className="px-3 py-1">
            <summary className="text-primary text-sm py-3 cursor-pointer">
              {en ? "Coach feedback" : "Feedback van je coach"}
            </summary>
            <FeedbackList
              notes={coachTips.filter((n) => n.exercise_id === g.exerciseId).slice(0, 5)}
              en={en}
              unit={unit}
            />
          </details>
        )}

        {g.instruction && (
          <p className="border-b border-line px-4 py-2 text-sm text-muted whitespace-pre-wrap">
            {g.instruction}
          </p>
        )}
        {g.sets.every(isStandard) && (
          <LiftTools
            owner={owner}
            exerciseId={g.exerciseId}
            before={performedAt}
            rows={g.sets}
            previous={g.previous}
            planned={g.planned}
            target={g.repTarget}
            editing={editing}
            prefs={prefs[g.exerciseId] ?? {}}
            step={prefs[g.exerciseId]?.step ?? defaultStep}
            change={(p) => changePrefs(g.exerciseId, p)}
            add={(sets) => {
              const merged = [...g.sets];
              for (const row of sets) {
                const at = merged.findIndex(
                  (r) =>
                    r.setType !== "warmup" ||
                    (!r.completed && Number(r.weight) > Number(row.weight)),
                );
                merged.splice(at < 0 ? merged.length : at, 0, row);
              }
              changeRows(gi, merged);
            }}
          />
        )}
        <SetEditor
          gi={gi}
          rows={g.sets}
          previous={g.previous}
          targetRir={g.targetRir}
          target={g.repTarget}
          editing={editing}
          step={prefs[g.exerciseId]?.step ?? defaultStep}
          onStep={(value) => changePrefs(g.exerciseId, { step: value })}
          onApply={(si) =>
            changeRows(
              gi,
              g.sets.map((row, index) =>
                index <= si || row.completed || row.setType !== "normal"
                  ? row
                  : { ...g.sets[si], rir: "", completed: false },
              ),
            )
          }
          onCopy={(si, field) => changeRows(gi, copyForward(g.sets, si, field))}
          onChange={(si, patch) => patchSet(gi, si, patch)}
          onSelectWeight={(si) => setPlateTarget({ gi, si })}
          onMode={(si, mode) => switchMode(gi, si, mode)}
          onCheck={(si) => toggleComplete(gi, si)}
          onAdd={() => addSet(gi)}
          onRepeat={(delta) => addSet(gi, true, delta)}
          onRemove={(si) => removeSet(gi, si)}
          onWarmup={() => addWarmup(gi)}
        />
      </section>
    );
  }

  return (
    <div
      className="logger flex min-h-0 flex-1 flex-col"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <p className="sr-only" role="status" aria-atomic="true">
        {en ? "Sets completed" : "Sets klaar"} {completedCount} / {totalSets} ·{" "}
        {restLeft === 0 ? (en ? "Rest over" : "Rust voorbij") : ""}
      </p>
      <div className="border-b border-line bg-surface">
        <div className="log-head mx-auto flex max-w-3xl items-center gap-2 px-3 py-2">
          <Link
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface2"
            prefetch={false}
            onClick={(e) => {
              if (!editing && (offlineKit || disconnected)) {
                e.preventDefault();
                location.assign("/offline");
              }
            }}
            href={editing ? "/history" : offlineKit || disconnected ? "/offline" : "/dashboard"}
            aria-label={t("common.back")}
          >
            <ArrowLeft size={21} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-bold">{dayName}</h1>
            <button
              type="button"
              className={`min-h-11 flex items-center gap-1 text-xs ${sync === "retry" ? "text-danger" : "text-muted"}`}
              onClick={flush}
            >
              {disconnected || local ? (
                <>
                  <CloudOff size={15} />
                  {en ? "On device" : "Op dit toestel"}
                </>
              ) : (
                <>
                  {sync === "retry" ? <CloudOff size={15} /> : <Cloud size={15} />}{" "}
                  {t("log." + sync)}
                </>
              )}
            </button>
          </div>
          <button
            type="button"
            className="grid size-11 place-items-center"
            onClick={openPlates}
            aria-label={t("plate.title")}
          >
            <Calculator size={20} />
          </button>
          {!editing && (
            <label className="flex items-center gap-1 text-muted">
              <Timer size={17} />
              <select
                className="min-h-11 text-sm"
                aria-label={t("wk.rest")}
                value={restDuration}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  setRestDuration(value);
                  if (!value) stopRest();
                  try {
                    localStorage.setItem("gymapp-rest-duration", String(value));
                  } catch {}
                }}
              >
                {[0, 60, 90, 120, 150, 180, 240].map((s) => (
                  <option key={s} value={s}>
                    {s ? fmtTime(s) : t("log.off")}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      {(localError || prefsError) && (
        <p role="alert" className="p-2 text-center text-xs text-warning">
          {t("log.storage")}
        </p>
      )}
      {editing && sync === "local" && (
        <button
          className="min-h-11 text-sm text-danger"
          onClick={() => {
            try {
              localStorage.removeItem(draftKey);
            } catch {}
            router.replace("/workout/" + sessionId + "/done");
          }}
        >
          {t("log.discard")}
        </button>
      )}
      {undo && (
        <button
          className="flex min-h-11 items-center justify-center gap-2 bg-primary/10 text-primary"
          onClick={() => {
            if (undo.some((g, i) => g.sets.length < groups[i]?.sets.length)) stopRest();
            setGroups(undo);
            setPlateTarget(null);
            setJumpTo(null);
            setUndo(null);
          }}
        >
          <RotateCcw size={16} /> {t("log.undo")}
        </button>
      )}
      {!editing && (
        <div className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-3xl items-center gap-1 px-2">
            <button
              type="button"
              className="min-h-11 rounded-lg px-3 text-sm font-bold text-muted aria-pressed:bg-primary/15 aria-pressed:text-primary"
              aria-pressed={focus}
              onClick={() => {
                setFocused(next >= 0 ? next : 0);
                setFocus(!focus);
              }}
            >
              {focus ? (en ? "All exercises" : "Alle oefeningen") : "Focus"}
            </button>
            <button
              type="button"
              className="min-h-11 px-2 text-sm font-semibold text-muted aria-pressed:text-warning"
              aria-pressed={paused}
              onClick={toggleClock}
            >
              {paused ? (en ? "Resume" : "Hervatten") : en ? "Pause workout" : "Training pauzeren"}
            </button>
            <details className="relative ml-auto">
              <summary className="flex min-h-11 cursor-pointer items-center px-2 text-sm text-muted">
                {en ? "More" : "Meer"} ▾
              </summary>
              <div className="card absolute right-0 z-30 w-48 p-3 shadow-lg">
                {groups.length > 1 && (
                  <ShortSession
                    groups={groups}
                    owner={owner}
                    rest={restDuration}
                    apply={(kept) => {
                      setUndo(groups);
                      setPlateTarget(null);
                      setJumpTo(null);
                      const nextGroups = groups.filter((_, i) => kept.has(i));
                      setGroups(nextGroups);
                      setFocused(
                        Math.max(
                          0,
                          nextGroups.findIndex((g) => g.sets.some((s) => !s.completed)),
                        ),
                      );
                    }}
                  />
                )}
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={pilot}
                    onChange={(e) => {
                      setPilot(e.target.checked);
                      try {
                        localStorage.setItem("gym-pilot-timer", e.target.checked ? "yes" : "no");
                      } catch {}
                    }}
                  />
                  {en ? "GymPilot installed" : "GymPilot geïnstalleerd"}
                </label>
                {(["sound", "vibrate"] as const).map((k) => (
                  <label key={k} className="flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={feedback[k]}
                      onChange={() => signal(k)}
                    />
                    {k === "sound" ? (en ? "Sound" : "Geluid") : en ? "Vibration" : "Trilling"}
                  </label>
                ))}
              </div>
            </details>
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-3xl space-y-4 px-2 py-4 sm:px-4">
          {!editing && (
            <div className="flex flex-wrap items-center justify-between gap-1 px-1">
              <ScreenLock />
              {groups.length > 1 && (
                <select
                  aria-label={t("log.jump")}
                  value={focus ? String(Math.min(focused, groups.length - 1)) : ""}
                  onChange={(e) => goTo(Number(e.target.value))}
                  className="min-h-11 max-w-[48%] truncate rounded-xl bg-surface px-2 text-sm text-muted"
                >
                  <option value="" disabled>
                    {t("log.jump")}
                  </option>
                  {groups.map((g, i) => (
                    <option key={i} value={i}>
                      {g.sets.every((s) => s.completed) ? "✓ " : ""}
                      {g.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          {groups.length === 0 && (
            <div className="py-8 text-center">
              <Dumbbell size={44} className="mx-auto mb-4 text-primary" />
              <h2 className="text-xl font-bold">{t("log.first")}</h2>
            </div>
          )}
          {blocks.map((run) => {
            const superset = run.superset;
            if (superset == null) return renderLift(run.members[0]);
            const rounds = roundsOf(groups, superset);
            return (
              // div, geen section: elke oefening blijft een eigen sectie.
              <div
                key={"superset" + run.members[0]}
                role="group"
                aria-label={"Superset " + tags[run.members[0]]![0]}
                hidden={focus && !run.members.includes(shown)}
                className="superset-block rounded-[20px] border border-superset/40 bg-superset/10 p-1.5"
              >
                <div className="flex items-center justify-between gap-3 px-2 py-1 text-xs">
                  <div className="flex min-h-11 min-w-0 items-center gap-2">
                    <Link2 size={16} aria-hidden="true" className="text-superset" />
                    <p className="min-w-0">
                      <strong className="block text-sm text-superset">
                        Superset {tags[run.members[0]]![0]}
                      </strong>
                      <span className="tabular-nums text-muted">
                        {rounds.done >= rounds.total
                          ? t("log.roundsDone")
                          : `${t("log.roundOf")} ${rounds.done + 1}/${rounds.total} · ${t("log.round").toLowerCase()}`}
                      </span>
                    </p>
                  </div>
                  {!editing && (
                    <label className="flex min-h-11 max-w-[45%] items-center gap-2 text-muted">
                      <input
                        className="size-4"
                        type="checkbox"
                        checked={autoScroll}
                        onChange={(e) => {
                          setAutoScroll(e.target.checked);
                          try {
                            localStorage.setItem(
                              "gymapp-auto-scroll",
                              e.target.checked ? "on" : "off",
                            );
                          } catch {}
                        }}
                      />
                      {t("log.auto")}
                    </label>
                  )}
                </div>
                {focus && (
                  <div className="mb-1.5 flex gap-1.5">
                    {run.members.map((i) => (
                      <button
                        key={i}
                        type="button"
                        aria-pressed={i === shown}
                        onClick={() => goTo(i)}
                        className="min-h-11 min-w-0 flex-1 truncate rounded-xl bg-surface px-2 text-xs font-semibold text-muted aria-pressed:bg-superset/20 aria-pressed:text-fg"
                      >
                        <span className="text-superset">{tags[i]}</span> {groups[i].name}
                      </button>
                    ))}
                  </div>
                )}
                <div className="space-y-1.5">{run.members.map(renderLift)}</div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="w-full btn-ghost text-primary"
          >
            {t("wk.addExercise")}
          </button>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t("wk.notesPh")}
            rows={3}
            className="w-full card-flat px-4 py-3 placeholder:text-faint focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {restLeft !== null && (
        <div className="border-t border-primary/30 bg-primary/10">
          <div className="rest-strip mx-auto flex max-w-3xl items-center gap-1 px-2 py-2">
            <span
              className="mr-auto flex items-center gap-1 font-bold tabular-nums text-primary"
              role="timer"
            >
              <Timer size={18} />
              {fmtTime(restLeft)}
            </span>
            <button onClick={() => adjustRest(-15)}>
              −15<span className="sr-only">{en ? " seconds" : " seconden rust"}</span>
            </button>
            <button onClick={() => adjustRest(15)}>
              +15<span className="sr-only">{en ? " seconds" : " seconden rust"}</span>
            </button>
            <button
              onClick={restPaused ? resumeRest : pauseRest}
              aria-label={t(restPaused ? "wk.resume" : "wk.pause")}
            >
              {restPaused ? <Play size={16} /> : <Pause size={16} />}
            </button>
            <button onClick={stopRest}>{t("wk.skip")}</button>
            {pilot && !restPaused && restLeft > 0 && (
              <button
                type="button"
                onClick={() => {
                  const until = endsAtRef.current;
                  if (until && until > Date.now())
                    location.assign("gympilot://rest?until=" + Math.ceil(until / 1000));
                }}
              >
                {en ? "Copy to GymPilot" : "Kopieer naar GymPilot"}
              </button>
            )}
          </div>
        </div>
      )}
      <div
        className="border-t border-line bg-surface"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="h-1 bg-surface2">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: totalSets ? (100 * completedCount) / totalSets + "%" : "0%" }}
          />
        </div>
        <div className="log-bottom mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1 tabular-nums">
            <div className="flex items-center gap-2 text-lg font-bold">
              {fmtTime(elapsed)}{" "}
              <span className="text-xs text-muted">
                {completedCount}/{totalSets} sets
              </span>
            </div>
            <p className="truncate text-xs text-muted">
              {Math.round(volume).toLocaleString()} {unit} ·{" "}
              {paused
                ? en
                  ? "Paused"
                  : "Gepauzeerd"
                : editing
                  ? t("log.edit")
                  : t("wk.inProgress")}
            </p>
          </div>
          {next !== -1 && (
            <button
              onClick={() => goTo(next)}
              className="btn-ghost grid size-11 place-items-center p-0"
              aria-label={t("log.next")}
            >
              <ChevronDown size={20} />
            </button>
          )}
          <button
            className="btn-primary px-4"
            disabled={pending || !ready}
            onClick={() => {
              setFailed(false);
              review.current?.showModal();
            }}
          >
            {t(editing ? "common.save" : "log.finish")}
          </button>
        </div>
      </div>
      <dialog
        ref={review}
        aria-labelledby="review-title"
        className="m-auto w-[min(90%,400px)] rounded-2xl border border-line bg-surface p-6 text-fg backdrop:bg-black/70"
        onCancel={(e) => {
          if (pending) e.preventDefault();
        }}
      >
        <CircleCheck size={32} className="mb-3 text-primary" />
        <h2 id="review-title" className="text-xl font-bold">
          {dayName}
        </h2>
        <p className="mt-2 font-semibold">
          {fmtTime(elapsed)} · {completedCount}/{totalSets} sets
        </p>
        {
          <p className="mt-1 text-sm text-muted">
            {en ? "Working volume" : "Werkvolume"} {workVolume} {unit} · {en ? "Total" : "Totaal"}{" "}
            {volume} {unit}
          </p>
        }
        <p className="my-4 text-sm text-muted">
          {!completedCount
            ? t("log.none")
            : !valid
              ? t("log.invalid")
              : completedCount < totalSets
                ? t("log.partial")
                : t("log.all")}
        </p>
        {disconnected && !editing && (
          <p className="mb-3 text-sm text-primary">
            {en
              ? "Saved on this device. Syncs automatically when back online."
              : "Je training wordt op dit toestel bewaard en automatisch gesynchroniseerd zodra je weer online bent."}
          </p>
        )}
        {!editing && valid && (
          <details className="mb-4 text-sm">
            <summary className="cursor-pointer text-primary">{t("log.durationHint")}</summary>
            <label className="mt-2 block">
              {t("log.duration")}
              <input
                className="input mt-1"
                type="number"
                inputMode="numeric"
                min="1"
                max="1440"
                placeholder={String(Math.round(elapsed / 60))}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </label>
          </details>
        )}
        {failed && (
          <p className="mb-3 text-sm text-danger" role="alert">
            {t("log.failed")}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-ghost flex-1"
            disabled={pending}
            onClick={() => review.current?.close()}
          >
            {t("common.back")}
          </button>
          {valid && (
            <button
              className="btn-primary flex-1"
              disabled={pending || !durationOk}
              onClick={stopWorkout}
            >
              {pending ? t("wk.saving") : t("common.save")}
            </button>
          )}
        </div>
      </dialog>
      {showPlates && (
        <PlateCalculator
          initial={plateSet ? num(plateSet.weight) : null}
          exercise={
            plateGroup && plateTarget
              ? plateGroup.name + " · " + t("wk.set") + " " + (plateTarget.si + 1)
              : undefined
          }
          onApply={
            plateSet && plateTarget && !plateSet.completed
              ? (value) => patchSet(plateTarget.gi, plateTarget.si, { weight: String(value) })
              : undefined
          }
          onClose={() => setShowPlates(false)}
        />
      )}
      {showAdd && (
        <ExercisePicker
          kit={cached}
          quickPick
          onPick={addExercise}
          onClose={() => setShowAdd(false)}
        />
      )}
      {swapIdx !== null && (
        <ExercisePicker
          replacing={groups[swapIdx]?.exerciseId}
          kit={cached}
          onPick={swapExercise}
          onClose={() => setSwapIdx(null)}
        />
      )}
      {detailEx && (
        <ExerciseDetailModal
          offline={!!cached}
          exercise={detailEx}
          onClose={() => setDetailEx(null)}
        />
      )}
    </div>
  );
}
