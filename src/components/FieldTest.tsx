"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { quality, markOpen, type Totals } from "@/lib/quality";
type Trial = {
  task: number;
  person: number;
  after: boolean;
  start: number;
  taps: number;
  seconds?: number;
};
const key = "gym-trial";
function current(): Trial | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
export function TestMonitor() {
  const path = usePathname();
  const [running, run] = useState(false);
  useEffect(() => {
    if (path === "/test") return;
    const refresh = () => run(!!current() && !current()?.seconds);
    refresh();
    function tap(e: MouseEvent) {
      const node = e.target instanceof Element ? e.target : null;
      const link = node?.closest("a")?.getAttribute("href") ?? "";
      if (/^\/workout\/[^/?]+$/.test(link) || link.startsWith("/offline?resume=")) markOpen();
      if (node?.closest("#stop-trial") || !e.isTrusted) return;
      const r = current();
      if (r && !r.seconds)
        try {
          sessionStorage.setItem(key, JSON.stringify({ ...r, taps: r.taps + 1 }));
        } catch {}
    }
    window.addEventListener("gym-trial", refresh);
    document.addEventListener("click", tap, true);
    return () => {
      window.removeEventListener("gym-trial", refresh);
      document.removeEventListener("click", tap, true);
    };
  }, [path]);
  if (!running || path === "/test") return null;
  return (
    <button
      type="button"
      id="stop-trial"
      className="fixed right-2 top-1/3 z-[90] rounded-full bg-primary text-primary-fg text-xs font-bold min-h-11 px-3 shadow-lg"
      onClick={() => {
        const r = current();
        if (r)
          sessionStorage.setItem(
            key,
            JSON.stringify({
              ...r,
              seconds: Math.max(1, Math.round((Date.now() - r.start) / 1000)),
            }),
          );
        run(false);
        window.dispatchEvent(new Event("gym-trial"));
      }}
    >
      Stop test
    </button>
  );
}
export function FieldTest({ en }: { en: boolean }) {
  const [stats, set] = useState<Totals | null>(null);
  const [err, error] = useState(false);
  const [task, choose] = useState(0),
    [person, who] = useState(1),
    [after, phase] = useState(false);
  const [result, show] = useState<Trial | null>(null);
  const [rows, list] = useState<(Trial & { errors: number; help: number })[]>([]);
  const tasks = en
    ? ["Repeat a set", "Swap equipment", "Resume offline", "Share and remove a clip"]
    : ["Herhaal een set", "Wissel van toestel", "Hervat offline", "Deel en verwijder een video"];
  useEffect(() => {
    const refresh = () => show(current());
    refresh();
    try {
      list(JSON.parse(localStorage.getItem("gym-trials") ?? "[]"));
    } catch {
      error(true);
    }
    void quality("read")
      .then(set)
      .catch(() => error(true));
    window.addEventListener("gym-trial", refresh);
    return () => window.removeEventListener("gym-trial", refresh);
  }, []);
  function change(r: Trial | null) {
    try {
      if (r) sessionStorage.setItem(key, JSON.stringify(r));
      else sessionStorage.removeItem(key);
      window.dispatchEvent(new Event("gym-trial"));
    } catch {
      error(true);
    }
  }
  function save(data: typeof rows) {
    try {
      localStorage.setItem("gym-trials", JSON.stringify(data));
      list(data);
      change(null);
    } catch {
      error(true);
    }
  }
  return (
    <details className="card-flat p-4 mt-6 text-sm">
      <summary className="font-bold min-h-11 cursor-pointer py-3">
        {en ? "Speed and usability test" : "Snelheid en praktijktest"}
      </summary>
      <p className="text-muted">
        {en
          ? "Only on this device. Counts are shared between users of this browser. No training content is recorded."
          : "Alleen op dit toestel. De tellers gelden voor iedereen die deze browser gebruikt. Er wordt geen trainingsinhoud bijgehouden."}
      </p>
      {stats && (
        <div className="my-4 grid grid-cols-2 gap-3">
          <div>
            {en ? "First editable set" : "Eerste bewerkbare set"}
            <b className="block text-xl">
              {stats.opens ? (stats.milliseconds / stats.opens / 1000).toFixed(2) + " s" : "–"}
            </b>
            {stats.opens} ×
          </div>
          <div>
            {en ? "Sync failures" : "Syncfouten"}
            <b className="block text-xl">
              {stats.attempts ? ((stats.failures * 100) / stats.attempts).toFixed(1) + "%" : "–"}
            </b>
            {stats.failures} / {stats.attempts}
          </div>
        </div>
      )}
      <button
        type="button"
        className="btn-ghost w-full mt-2"
        onClick={() =>
          quality(stats ? "off" : "on")
            .then(set)
            .catch(() => error(true))
        }
      >
        {stats
          ? en
            ? "Stop and clear counters"
            : "Stop en wis tellers"
          : en
            ? "Measure speed"
            : "Snelheid meten"}
      </button>
      <h3 className="font-bold text-base mt-6">{en ? "Field test" : "Praktijktest"}</h3>
      <p className="text-muted mb-3">
        {en
          ? "Use a test account. Perform the task, tap Stop test and return here in the same tab. Only share a video with permission."
          : "Gebruik een testaccount. Voer de taak uit, tik op Stop test en kom in hetzelfde tabblad hier terug. Deel een video alleen met toestemming."}
      </p>
      {!result ? (
        <div className="space-y-2">
          <select
            aria-label={en ? "Participant" : "Deelnemer"}
            className="input w-full"
            value={person}
            onChange={(e) => who(+e.target.value)}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {en ? "Participant" : "Deelnemer"} {n}
              </option>
            ))}
          </select>
          <select
            aria-label={en ? "Task" : "Taak"}
            className="input w-full"
            value={task}
            onChange={(e) => choose(+e.target.value)}
          >
            {tasks.map((v, i) => (
              <option key={v} value={i}>
                {v}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 min-h-11">
            <input
              type="checkbox"
              className="size-5"
              checked={after}
              onChange={(e) => phase(e.target.checked)}
            />
            {en ? "After change" : "Na wijziging"}
          </label>
          <button
            type="button"
            className="btn-primary w-full"
            onClick={() => change({ person, task, after, start: Date.now(), taps: 0 })}
          >
            Start test
          </button>
        </div>
      ) : (
        <div>
          {tasks[result.task]}
          {result.seconds && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                save([
                  ...rows,
                  {
                    ...result,
                    start: 0,
                    errors: Number(fd.get("errors")),
                    help: Number(fd.get("help")),
                  },
                ]);
              }}
            >
              <b className="block">
                {result.seconds} s · {result.taps} {en ? "taps" : "tikken"}
              </b>
              {["errors", "help"].map((k, i) => (
                <label key={k} className="flex justify-between items-center my-2">
                  {(en ? ["Mistakes", "Help requests"] : ["Vergissingen", "Hulpvragen"])[i]}
                  <input
                    name={k}
                    type="number"
                    min={0}
                    required
                    max={999}
                    defaultValue={0}
                    className="input max-w-24"
                  />
                </label>
              ))}
              <button className="btn-primary w-full">{en ? "Save trial" : "Test bewaren"}</button>
            </form>
          )}
          <button className="btn-ghost w-full" type="button" onClick={() => change(null)}>
            {en ? "Discard trial" : "Test annuleren"}
          </button>
        </div>
      )}
      {rows.length > 0 && (
        <>
          <ul className="divide-y divide-line mt-4">
            {rows.map((r, i) => (
              <li className="py-2" key={i}>
                <strong>
                  #{r.person} · {tasks[r.task]} ·{" "}
                  {r.after ? (en ? "After" : "Na") : en ? "Before" : "Voor"}
                </strong>
                <br />
                {r.seconds} s · {r.taps} {en ? "taps" : "tikken"} · {r.errors}{" "}
                {en ? "errors" : "fouten"} · {r.help} {en ? "help requests" : "hulpvragen"}
              </li>
            ))}
          </ul>
          <button
            className="btn-ghost w-full"
            type="button"
            onClick={() => {
              if (confirm(en ? "Clear all trials?" : "Alle tests wissen?")) save([]);
            }}
          >
            {en ? "Clear trials" : "Tests wissen"}
          </button>
        </>
      )}
      {err && (
        <p role="alert">{en ? "Device storage unavailable" : "Lokale opslag niet beschikbaar"}</p>
      )}
    </details>
  );
}
