"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Dumbbell,
  Repeat2,
  WifiOff,
  ArrowLeftRight,
  ShieldCheck,
  Share2,
  Video,
} from "lucide-react";
import { SetEditor } from "@/components/SetEditor";
import { ExercisePicker } from "@/components/ExercisePicker";
import { extraSet, type SetRow } from "@/lib/setEntry";
import { copyForward } from "@/lib/liftTools";
import type { Kit } from "@/lib/offlineTraining";
import { validPerformedSet } from "@/lib/training";
import { ClipPreview } from "@/components/ClipPreview";

const kit: Kit = {
  owner: "public-test",
  favorites: [],
  previous: {},
  updated: 0,
  unit: "kg",
  lang: "nl",
  plans: [],
  exercises: [
    ["Bench press", "barbell"],
    ["Dumbbell press", "dumbbell"],
    ["Chest press", "machine"],
    ["Cable fly", "cable"],
  ].map(([name, equipment], i) => ({
    id: "test" + i,
    name,
    equipment,
    primary_muscles: ["chest"],
    secondary_muscles: [],
    instructions: [],
    image_urls: [],
    level: "beginner",
    category: "strength",
    mechanic: "compound",
    force: "push",
  })),
};
const tasks = [
  {
    title: "Een set herhalen",
    icon: Repeat2,
    goal: "Je deed net opnieuw 8 herhalingen met 40 kg. Registreer die tweede set.",
  },
  {
    title: "Van toestel wisselen",
    icon: ArrowLeftRight,
    goal: "De halterbank is bezet. Wissel naar de machine voor chest press.",
  },
  {
    title: "Offline hervatten",
    icon: WifiOff,
    goal: "Je eerste set staat klaar. Hervat zonder internet en vink je volgende set van 8 × 40 kg af.",
  },
  {
    title: "Een video controleren",
    icon: Video,
    goal: "Probeer de voorbeeldweergave en verwijder daarna de video. Kies alleen een kort fragment van jezelf.",
  },
];
const key = "gym-public-trial-v1";
type Score = {
  task: number;
  seconds: number;
  taps: number;
  mistakes: number;
  help: boolean;
  ok: boolean;
  offline: boolean;
};
type State = {
  task: number;
  start: number;
  scores: Score[];
  phase: "home" | "ready" | "go" | "check" | "done";
  saved?: boolean;
  taps: number;
  offline?: boolean;
  finished?: number;
  skipped?: boolean;
  attempts: number;
};
const initial: State = { task: 0, phase: "home", start: 0, scores: [], taps: 0, attempts: 0 };
const seed: SetRow = {
  weight: "40",
  reps: "8",
  oneRm: "",
  rir: "",
  setType: "normal",
  completed: true,
};
function demoRows(i: number) {
  return i === 2 ? [seed, { ...seed, completed: false }] : [seed];
}
export function Trial() {
  const [s, update] = useState<State>(initial),
    [ready, prepare] = useState(false),
    [resume, restore] = useState(false);
  const [message, tell] = useState(""),
    [pick, choose] = useState(false),
    [rows, edit] = useState<SetRow[]>([seed]),
    [step, increment] = useState(2.5);
  const [local, storage] = useState(true),
    [file, video] = useState<File>(),
    [playable, setPlayable] = useState(false),
    [feedback, note] = useState("");
  const title = useRef<HTMLHeadingElement>(null),
    taps = useRef(0),
    reopenedOffline = useRef(false);
  function save(value: State) {
    const next = { ...value, taps: taps.current };
    update(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      storage(false);
    }
  }
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(key);
      if (stored) {
        const x: State = JSON.parse(stored);
        if (tasks[x.task] && Array.isArray(x.scores) && x.scores.length <= 4) {
          update(x);
          taps.current = x.taps;
          edit(demoRows(x.task));
          reopenedOffline.current =
            x.task === 2 &&
            !!x.saved &&
            x.phase === "go" &&
            !navigator.onLine &&
            location.hash === "#opnieuw";
          restore(!!x.saved && x.phase === "go");
        }
      }
    } catch {
      storage(false);
    }
    let active = true;
    async function cache() {
      if (!("serviceWorker" in navigator)) return;
      const reg = await navigator.serviceWorker.ready;
      if (!reg.active || !active) return;
      const channel = new MessageChannel();
      channel.port1.onmessage = (e) => {
        if (active) prepare(!!e.data && !!navigator.serviceWorker.controller);
        channel.port1.close();
      };
      reg.active.postMessage({ type: "prepare-test" }, [channel.port2]);
    }
    const preparePage = () => {
      void cache().catch(() => {});
    };
    preparePage();
    navigator.serviceWorker?.addEventListener("controllerchange", preparePage);
    return () => {
      active = false;
      navigator.serviceWorker?.removeEventListener("controllerchange", preparePage);
    };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (s.phase !== "home") title.current?.focus({ preventScroll: true });
  }, [s.phase, s.task]);
  const task = tasks[s.task];
  const Icon = task.icon;
  function start() {
    taps.current = 0;
    tell("");
    video(undefined);
    restore(false);
    edit(demoRows(s.task));
    save({
      ...s,
      start: Date.now(),
      phase: "go",
      attempts: 0,
      saved: false,
      skipped: false,
      offline: false,
    });
  }
  function done(skipped = false) {
    choose(false);
    video(undefined);
    tell("");
    save({
      ...s,
      phase: "check",
      skipped,
      finished: Math.max(1, Math.round((Date.now() - s.start) / 1000)),
    });
  }
  function wrong() {
    save({ ...s, attempts: s.attempts + 1 });
    tell("Dat komt nog niet overeen met de opdracht. Je kunt opnieuw proberen.");
  }
  function change(next: SetRow[]) {
    edit(next);
    tell("");
    if (next.length >= 2 && next.every((r) => r.completed)) {
      if (
        next.length === 2 &&
        next.every(
          (r) =>
            r.setType === "normal" &&
            (!r.measurement || r.measurement === "standard") &&
            Number(r.reps) === 8 &&
            Number(r.weight) === 40,
        )
      )
        done();
      else wrong();
    }
  }
  function patch(i: number, p: Partial<SetRow>) {
    change(rows.map((r, j) => (i === j ? { ...r, ...p } : r)));
  }
  function next(score: Score) {
    const scores = [...s.scores, score];
    taps.current = 0;
    tell("");
    restore(false);
    note("");
    save({
      ...initial,
      scores,
      phase: scores.length === tasks.length ? "done" : "ready",
      task: Math.min(scores.length, tasks.length - 1),
    });
  }
  function reset() {
    video(undefined);
    restore(false);
    edit([seed]);
    note("");
    update(initial);
    tell("");
    taps.current = 0;
    try {
      history.replaceState(null, "", location.pathname);
      sessionStorage.removeItem(key);
    } catch {}
  }
  const report = [
    "GymApp · praktijktest",
    ...s.scores.map(
      (r) =>
        tasks[r.task].title +
        " · " +
        (r.ok ? "gelukt" : "overgeslagen") +
        " · " +
        r.seconds +
        " s · " +
        r.taps +
        " tikken · " +
        r.mistakes +
        " vergissingen · " +
        (r.help ? "met hulp" : "zonder hulp") +
        (r.task === 2 ? (r.offline ? " · offline" : " · online") : ""),
    ),
  ].join("\n");
  async function share(text: string, link = false) {
    try {
      if (navigator.share) {
        await navigator.share(link ? { url: text } : { text });
        return;
      }
      await navigator.clipboard.writeText(text);
      note("Gekopieerd.");
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        note(link ? text : "Open ‘Bekijk of kopieer tekst’ om de tekst te kopiëren.");
    }
  }
  const saved = s.task === 2 && s.saved;
  return (
    <div
      onClickCapture={(e) => {
        if (s.phase === "go" && !(e.target as HTMLElement).closest("[data-skip]")) taps.current++;
      }}
    >
      <div className="flex items-center justify-between mb-6">
        <div className="flex gap-2 items-center font-bold">
          <Dumbbell className="text-primary" />
          GymApp
        </div>
        <span className="text-xs font-semibold text-muted">
          {s.phase === "home"
            ? "Praktijktest"
            : s.phase === "done"
              ? "Resultaat"
              : s.task + 1 + " van 4"}
        </span>
      </div>
      {s.phase !== "home" && (
        <div className="mb-6 flex gap-2" aria-hidden>
          {tasks.map((t, i) => (
            <div
              key={i}
              className={
                "h-1.5 flex-1 rounded-full " +
                (i < s.scores.length
                  ? "bg-emerald-400"
                  : i === s.task
                    ? "bg-primary"
                    : "bg-surface2")
              }
            />
          ))}
        </div>
      )}
      <h1 className="text-3xl font-bold mb-3 focus:outline-none" tabIndex={-1} ref={title}>
        {s.phase === "home"
          ? "Probeer GymApp"
          : s.phase === "done"
            ? "Bedankt voor je hulp!"
            : task.title}
      </h1>
      {s.phase === "home" && (
        <>
          <p className="text-muted mb-5">
            Test in een paar minuten hoe je een training bijhoudt. Je hebt geen account of gewichten
            nodig.
          </p>
          <div className="card-flat px-4 divide-y divide-line">
            {tasks.map(({ title, icon: I }, i) => (
              <div key={title} className="py-4 flex gap-3 items-center">
                <I size={21} className="text-primary" />
                <span className="flex-1">{title}</span>
                {i === 3 && <span className="text-xs text-muted">Optioneel</span>}
              </div>
            ))}
          </div>
          <p className="text-sm my-5">
            <ShieldCheck size={18} className="inline mr-2 text-primary" />
            Je werkt met voorbeeldsets. Je tijd, tikken en antwoorden blijven in dit tabblad. Je
            kiest zelf of je het resultaat deelt. Een video blijft op je toestel.
          </p>
          <button
            className="btn-primary flex items-center justify-center w-full gap-2"
            onClick={() => save({ ...initial, phase: "ready" })}
          >
            Begin de test <ArrowRight size={19} />
          </button>
          <button
            className="btn-ghost flex items-center justify-center w-full mt-2 gap-2"
            onClick={() => share(location.origin + "/test", true)}
          >
            <Share2 size={16} />
            Deel de testlink
          </button>
        </>
      )}
      {s.phase === "ready" && (
        <section className="card-flat p-5 space-y-5">
          <Icon size={28} className="text-primary" />
          <p className="text-lg">{task.goal}</p>
          <p className="text-muted text-sm">
            {s.task === 2
              ? "Laat internet voorlopig aan. Je krijgt zo een seintje om de verbinding te verbreken."
              : s.task === 3
                ? "Optionele proef van de bediening. Je verstuurt niets naar een coach."
                : "Probeer dit zelf, zonder hulp. De tijd start zodra je hieronder tikt."}
          </p>
          <button className="btn-primary w-full" onClick={start}>
            Start opdracht
          </button>
          {s.task === 3 && (
            <button
              className="btn-ghost w-full"
              onClick={() =>
                next({
                  task: 3,
                  seconds: 0,
                  taps: 0,
                  ok: false,
                  mistakes: 0,
                  offline: false,
                  help: false,
                })
              }
            >
              Zonder video afronden
            </button>
          )}
        </section>
      )}
      {s.phase === "go" && (
        <>
          <p className="text-muted mb-4">{task.goal}</p>
          {s.task === 1 ? (
            <section className="card-flat p-4">
              <h2 className="font-bold mb-4">Bench press</h2>
              <button className="btn-ghost w-full" onClick={() => choose(true)}>
                Oefening wisselen
              </button>
              {pick && (
                <ExercisePicker
                  kit={kit}
                  replacing="test0"
                  onClose={() => choose(false)}
                  onPick={(ex) => {
                    choose(false);
                    if (ex.id === "test2") done();
                    else wrong();
                  }}
                />
              )}
            </section>
          ) : s.task === 3 ? (
            <div className="card-flat p-4 space-y-4">
              <label className="block">
                MP4, MOV of WebM tot 3 MB
                <input
                  className="block mt-3 w-full min-h-11"
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    setPlayable(false);
                    video(undefined);
                    tell("");
                    e.target.value = "";
                    if (!f) return;
                    if (
                      !f.size ||
                      f.size > 3145728 ||
                      !["video/mp4", "video/webm", "video/quicktime"].includes(f.type)
                    ) {
                      tell("Kies een korter fragment in een ondersteund formaat.");
                      return;
                    }
                    video(f);
                  }}
                />
              </label>
              {file && (
                <>
                  <ClipPreview file={file} en={false} onReady={setPlayable} />
                  <button
                    type="button"
                    className="btn-ghost w-full"
                    onClick={() => {
                      if (playable) done();
                      else video(undefined);
                    }}
                  >
                    Video verwijderen
                  </button>
                </>
              )}
            </div>
          ) : s.task === 2 && (!saved || resume) ? (
            <div className="card-flat p-4 space-y-4">
              <p className="font-semibold">Bench press · 1 set klaar</p>
              {!saved ? (
                <>
                  <p className="text-sm text-muted" role="status">
                    {ready && local
                      ? "Klaar voor offline gebruik. Zet nu je internet uit en heropen de test met de knop hieronder."
                      : "Offline opslag nog niet bevestigd. Je kunt de opdracht ook online oefenen."}
                  </p>
                  <button
                    className="btn-primary w-full"
                    onClick={() => {
                      if (ready && local) {
                        save({ ...s, saved: true });
                        history.replaceState(null, "", "#opnieuw");
                        location.reload();
                      } else {
                        save({ ...s, saved: true });
                        restore(true);
                      }
                    }}
                  >
                    Test heropenen
                  </button>
                </>
              ) : (
                <button
                  className="btn-primary w-full"
                  onClick={() => {
                    save({
                      ...s,
                      offline: reopenedOffline.current && resume,
                    });
                    restore(false);
                  }}
                >
                  Training hervatten
                </button>
              )}
            </div>
          ) : (
            <section className="card-flat logger">
              <h2 className="p-4 font-bold">Bench press</h2>
              <SetEditor
                rows={rows}
                previous={[]}
                target="8"
                gi={0}
                editing={false}
                step={step}
                onStep={increment}
                onChange={patch}
                onApply={(i) =>
                  change(
                    rows.map((r, j) =>
                      j > i && !r.completed ? { ...rows[i], completed: false } : r,
                    ),
                  )
                }
                onMode={(i, measurement) => patch(i, { ...extraSet([]), measurement })}
                onSelectWeight={() => {}}
                onCheck={(i) => {
                  const r = rows[i];
                  if (
                    !r.completed &&
                    !validPerformedSet({
                      ...r,
                      weight: Number(r.weight),
                      reps: Number(r.reps),
                      rir: r.rir ? Number(r.rir) : null,
                    })
                  )
                    return false;
                  patch(i, { completed: !r.completed });
                  return true;
                }}
                onAdd={() => change([...rows, extraSet(rows)])}
                onRemove={(i) => change(rows.filter((_, j) => i !== j))}
                onWarmup={() => change([{ ...extraSet([]), setType: "warmup" }, ...rows])}
                onRepeat={(delta) => {
                  const r = extraSet(rows);
                  change([
                    ...rows,
                    { ...r, reps: String(Number(r.reps) + delta), completed: true },
                  ]);
                }}
                onCopy={(i, field) => change(copyForward(rows, i, field))}
              />
            </section>
          )}
          {message && (
            <p role="alert" className="my-3 text-warning">
              {message}
            </p>
          )}
          <div className="flex flex-wrap gap-2 mt-4" data-skip>
            <button
              className="btn-ghost flex-1"
              onClick={() => {
                tell("");
                edit(demoRows(s.task));
                choose(false);
                video(undefined);
              }}
            >
              Herstel voorbeeld
            </button>
            <button className="min-h-11 text-sm text-muted px-2" onClick={() => done(true)}>
              Overslaan
            </button>
          </div>
        </>
      )}
      {s.phase === "check" && (
        <form
          className="space-y-4 card-flat p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            next({
              task: s.task,
              ok: !s.skipped,
              seconds: s.finished ?? 0,
              taps: s.taps,
              mistakes: Number(fd.get("errors")),
              help: fd.has("help"),
              offline: !!s.offline,
            });
          }}
        >
          <p role="status" className="font-semibold">
            <Check className="inline mr-2" size={18} />
            {s.skipped ? "Overgeslagen" : "Gelukt"} · {s.finished} s · {s.taps} tikken
          </p>
          {s.task === 2 && (
            <p>
              {s.offline
                ? "Offline hervat. Je mag weer online gaan."
                : "Online oefening. Geen offline hervatting bevestigd."}
            </p>
          )}
          <label className="block">
            Hoe vaak vergiste je je?
            <input
              className="input mt-2"
              name="errors"
              type="number"
              inputMode="numeric"
              min="0"
              max="999"
              defaultValue={s.attempts}
              required
            />
          </label>
          <label className="min-h-11 flex items-center gap-3">
            <input type="checkbox" className="size-5" name="help" />
            Ik had hulp nodig
          </label>
          <button className="btn-primary w-full">
            {s.task === 3 ? "Bekijk resultaat" : "Volgende opdracht"}
          </button>
        </form>
      )}
      {s.phase === "done" && (
        <>
          <p className="text-muted mb-4">
            Deel je resultaat met wie je uitnodigde. Er staan geen namen, gewichten of beelden in.
          </p>
          <div className="card-flat divide-y divide-line px-4">
            {s.scores.map((r) => (
              <div key={r.task} className="py-3">
                <strong>{tasks[r.task].title}</strong>
                <p className="text-sm text-muted">
                  {r.ok
                    ? r.seconds + " s · " + r.taps + " tikken · " + r.mistakes + " fouten"
                    : "Overgeslagen"}
                  {r.help ? " · met hulp" : ""}
                  {r.task === 2 ? (r.offline ? " · offline" : " · online") : ""}
                </p>
              </div>
            ))}
          </div>
          <button
            className="btn-primary flex items-center justify-center gap-2 w-full mt-4"
            onClick={() => share(report)}
          >
            <Share2 size={17} />
            Deel resultaat
          </button>
          <details className="my-3">
            <summary className="min-h-11 text-sm text-primary cursor-pointer py-3">
              Bekijk of kopieer tekst
            </summary>
            <textarea aria-label="Testresultaat" className="input h-56" readOnly value={report} />
          </details>
        </>
      )}
      {feedback && <p role="status">{feedback}</p>}
      {s.phase !== "home" && (
        <button
          data-skip
          className="block mx-auto min-h-11 text-sm mt-4 text-muted"
          onClick={() => {
            if (confirm("Test en lokale resultaten wissen?")) reset();
          }}
        >
          Wissen en opnieuw beginnen
        </button>
      )}
    </div>
  );
}
