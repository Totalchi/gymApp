"use client";
import { ClipPreview } from "./ClipPreview";
import { useEffect, useState } from "react";
import { useRefresh } from "@/lib/useRefresh";
import { Check, ChevronDown, LockKeyhole, MessageCircle } from "lucide-react";
import { openDb } from "@/lib/supabase/lazy";
import {
  clipFields,
  labels,
  type Rating,
  type Note,
  type Review,
  type Relation,
  type Clip,
  type Coach,
} from "@/lib/coaching";
import { describeSet, type Measured } from "@/lib/measurement";
import { gymDay } from "@/lib/training";
import type { WeightUnit } from "@/lib/units";

export type ExerciseRef = Measured & {
  exercise_id: string;
  exercise_name: string | null;
  position: number;
  set_number: number;
};
function useWrite(en: boolean, refresh = true) {
  const refreshPage = useRefresh();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
      if (refresh) refreshPage();
    } catch {
      setError(
        en
          ? "Could not save. Check your connection and coach link."
          : "Opslaan mislukt. Controleer je verbinding en coachkoppeling.",
      );
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    alert: error ? (
      <p className="text-sm text-warning" role="alert">
        {error}
      </p>
    ) : null,
  };
}
export function ShareControls({ rel, name, en }: { rel: Relation; name: string; en: boolean }) {
  const { run, busy, alert } = useWrite(en);
  const [metrics, setMetrics] = useState(rel.share_metrics),
    [photos, setPhotos] = useState(rel.share_photos);
  const [saved, setSaved] = useState(false);
  const changed = metrics !== rel.share_metrics || photos !== rel.share_photos;
  return (
    <details className="rounded-xl bg-surface2 p-3 text-sm">
      <summary className="cursor-pointer font-semibold min-h-11 flex items-center justify-between gap-2">
        <span className="min-w-0 break-words">
          {en ? "What can " : "Wat ziet "}
          {name}
          {en ? " see?" : "?"}
        </span>
        <ChevronDown size={16} />
      </summary>
      <p className="text-muted">
        {en
          ? "While linked, this coach can see workouts, workout notes, goals and assigned plans. Evaluations are private unless you choose this coach."
          : "Tijdens de koppeling ziet deze coach je trainingen, trainingsnotities, doelen en toegewezen schema’s. Je evaluatie blijft privé tenzij je deze coach kiest."}
      </p>
      <label className="flex items-center gap-3 min-h-12">
        <input
          className="size-5 shrink-0"
          type="checkbox"
          checked={metrics}
          onChange={(e) => {
            setMetrics(e.target.checked);
            setSaved(false);
          }}
        />
        {en ? "Measurements and their notes" : "Lichaamsmetingen en bijbehorende notities"}
      </label>
      <label className="flex items-center gap-3 min-h-12">
        <input
          className="size-5 shrink-0"
          type="checkbox"
          checked={photos}
          onChange={(e) => {
            setPhotos(e.target.checked);
            setSaved(false);
          }}
        />
        {en ? "Photos marked for sharing" : "Foto’s die ik voor delen heb gemarkeerd"}
      </label>
      <div className="p-3 rounded-xl bg-canvas text-xs text-muted mb-2">
        <strong className="text-fg block mb-1">
          {en ? "Preview after saving" : "Voorbeeld na bewaren"}
        </strong>
        {en ? "I can see the workouts and goals" : "Ik zie de trainingen en doelen"}
        {metrics ? (en ? ", measurements and notes" : ", metingen en notities") : ""}
        {photos ? (en ? " and selected photos" : " en geselecteerde foto’s") : ""}.
      </div>
      <button
        type="button"
        disabled={!changed || busy}
        className="btn-primary px-4 disabled:opacity-50"
        onClick={() =>
          run(async () => {
            await (await openDb())
              .from("coach_clients")
              .update({ share_metrics: metrics, share_photos: photos })
              .eq("id", rel.id)
              .eq("status", "active")
              .select("id")
              .single()
              .throwOnError();
            setSaved(true);
          })
        }
      >
        {en ? "Save sharing" : "Delen bewaren"}
      </button>
      {saved && (
        <p role="status" className="text-primary mt-2">
          {en ? "Saved" : "Opgeslagen"}
        </p>
      )}
      {alert}
    </details>
  );
}

export function ReviewForm({
  session,
  initial,
  coaches,
  en,
}: {
  session: string;
  initial: Review | null;
  coaches: Coach[];
  en: boolean;
}) {
  const [saved, setSaved] = useState(initial),
    [edit, setEdit] = useState(!initial);
  const [feeling, setFeeling] = useState<Rating | undefined>(initial?.feeling);
  const [comment, setComment] = useState(initial?.comment ?? ""),
    [coach, setCoach] = useState(initial?.relation_id ?? ""),
    [reply, setReply] = useState(!!initial?.wants_reply);
  const { busy, run, alert } = useWrite(en, false);
  const chosen = coaches.find((c) => c.id === coach);
  const recipient = coaches.find((c) => c.id === saved?.relation_id);
  async function save() {
    if (!feeling) return;
    const { data } = await (
      await openDb()
    )
      .from("training_reviews")
      .upsert(
        {
          session_id: session,
          feeling,
          comment: comment.trim(),
          relation_id: chosen?.id ?? null,
          wants_reply: !!chosen && reply,
        },
        { onConflict: "session_id" },
      )
      .select("*")
      .single()
      .throwOnError();
    setSaved(data);
    setEdit(false);
  }
  return (
    <section className="card-flat p-4 mt-4 text-left" id="evaluation">
      <h2 className="font-semibold">{en ? "How did that feel?" : "Hoe voelde je training?"}</h2>
      {saved && !edit ? (
        <>
          <p className="my-2 font-semibold text-primary">{labels[saved.feeling][en ? 1 : 0]}</p>
          <p className="text-sm break-words whitespace-pre-wrap">{saved.comment}</p>
          <p role="status" className="text-sm text-muted mt-2">
            {recipient
              ? (en ? "Shared with " : "Gedeeld met ") +
                recipient.name +
                (saved.wants_reply ? (en ? " · Feedback requested" : " · Feedback gevraagd") : "")
              : en
                ? "Saved privately"
                : "Privé bewaard"}
          </p>
          <div className="flex flex-wrap gap-3">
            <button className="min-h-11 text-sm text-primary" onClick={() => setEdit(true)}>
              {en ? "Edit" : "Aanpassen"}
            </button>
            {recipient && (
              <button
                disabled={busy}
                className="text-sm min-h-11"
                onClick={() =>
                  run(async () => {
                    const { data } = await (await openDb())
                      .from("training_reviews")
                      .update({ relation_id: null, wants_reply: false })
                      .eq("session_id", session)
                      .select("*")
                      .single()
                      .throwOnError();
                    setCoach("");
                    setReply(false);
                    setSaved(data);
                  })
                }
              >
                {en ? "Stop sharing" : "Delen stoppen"}
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1 my-3">
            {(Object.keys(labels) as Rating[]).map((v) => (
              <button
                type="button"
                key={v}
                aria-pressed={feeling === v}
                onClick={() => setFeeling(v)}
                className="min-h-12 text-sm rounded-xl font-semibold bg-surface2 aria-pressed:bg-primary aria-pressed:text-primary-fg"
              >
                {labels[v][en ? 1 : 0]}
              </button>
            ))}
          </div>
          {feeling && (
            <>
              <textarea
                className="input w-full min-h-20"
                maxLength={600}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                aria-label={en ? "Optional explanation" : "Optionele toelichting"}
                placeholder={
                  en ? "What went well or felt difficult?" : "Wat ging goed of vond je lastig?"
                }
              />
              {!!coaches.length && (
                <label className="text-sm block mt-2">
                  {en ? "Who may read this evaluation?" : "Wie mag deze evaluatie lezen?"}
                  <select
                    className="input mt-1"
                    value={chosen?.id ?? ""}
                    onChange={(e) => {
                      setCoach(e.target.value);
                      setReply(false);
                    }}
                  >
                    <option value="">{en ? "Only me" : "Alleen ik"}</option>
                    {coaches.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {chosen && (
                <label className="py-2 min-h-12 flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={reply}
                    className="size-5"
                    onChange={(e) => setReply(e.target.checked)}
                  />
                  {en ? "Ask for feedback" : "Feedback vragen"}
                </label>
              )}
              <button
                type="button"
                className="btn-primary w-full mt-2 break-words"
                disabled={busy}
                onClick={() => run(save)}
              >
                {chosen
                  ? (en ? "Share with " : "Delen met ") + chosen.name
                  : en
                    ? "Save privately"
                    : "Privé bewaren"}
              </button>
            </>
          )}
          {!chosen && (
            <p className="flex items-center gap-2 text-xs mt-2 text-muted">
              <LockKeyhole size={14} />
              {en ? "This evaluation is private." : "Deze evaluatie is privé."}
            </p>
          )}
        </>
      )}
      {alert}
    </section>
  );
}
export function FeedbackList({
  notes,
  en,
  unit,
  coach = false,
}: {
  notes: Note[];
  en: boolean;
  unit: WeightUnit;
  coach?: boolean;
}) {
  const [opened, setOpened] = useState<string[]>([]);
  const { run, busy, alert } = useWrite(en);
  if (!notes.length) return null;
  return (
    <div className="text-left space-y-3">
      {notes.map((n) => (
        <article key={n.id} className="rounded-xl p-3 bg-surface2 text-sm">
          <p className="flex gap-2 items-center text-primary text-xs mb-1">
            <MessageCircle size={14} />
            {gymDay(n.created_at)} · {n.exercise_name}
            {n.set_number != null ? " · Set " + n.set_number : ""}
          </p>
          {n.original && (
            <p className="text-xs text-muted mb-1">{describeSet(n.original, unit, en)}</p>
          )}
          <p className="whitespace-pre-wrap break-words">{n.body}</p>
          {n.seen || opened.includes(n.id) ? (
            <span className="text-xs text-muted inline-flex items-center gap-1 mt-1">
              <Check size={14} />
              {en ? "Read" : "Gelezen"}
            </span>
          ) : coach ? (
            <p className="text-xs mt-1 text-muted">{en ? "Unread" : "Nog niet gelezen"}</p>
          ) : (
            <button
              type="button"
              disabled={busy}
              className="text-xs text-primary min-h-11"
              onClick={() =>
                run(async () => {
                  await (await openDb())
                    .from("coach_feedback")
                    .update({ seen: true })
                    .eq("id", n.id)
                    .select("id")
                    .single()
                    .throwOnError();
                  setOpened((old) => [...old, n.id]);
                })
              }
            >
              {en ? "Mark as read" : "Markeer als gelezen"}
            </button>
          )}
        </article>
      ))}
      {alert}
    </div>
  );
}
export function CoachReply({
  relation,
  session,
  rows,
  en,
  unit,
  checked,
}: {
  relation: string;
  session: string;
  rows: ExerciseRef[];
  en: boolean;
  unit: WeightUnit;
  checked: boolean;
}) {
  const { run, busy, alert } = useWrite(en);
  const [choice, setChoice] = useState(""),
    [body, setBody] = useState(""),
    [sent, setSent] = useState(false);
  const options = rows.flatMap((s, i) => [
    ...(i && rows[i - 1].position === s.position && rows[i - 1].exercise_id === s.exercise_id
      ? []
      : [{ ...s, set_number: null }]),
    s,
  ]);
  const ref = choice !== "" ? options[Number(choice)] : null;
  return (
    <section className="card-flat p-4 my-4 space-y-3">
      <h2 className="font-semibold">
        {en ? "Feedback for the athlete" : "Feedback voor de sporter"}
      </h2>
      <label className="text-sm block">
        {en ? "Exercise or set" : "Oefening of set"}
        <select
          className="input mt-1"
          value={choice}
          onChange={(e) => {
            setChoice(e.target.value);
            setSent(false);
          }}
        >
          <option value="">{en ? "Choose…" : "Kies een oefening of set"}</option>
          {options.map((s, i) => (
            <option key={i} value={i}>
              {s.exercise_name ?? s.exercise_id}
              {s.set_number != null
                ? " · Set " + s.set_number + " · " + describeSet(s, unit, en)
                : en
                  ? " · Whole exercise"
                  : " · Hele oefening"}
            </option>
          ))}
        </select>
      </label>
      <textarea
        className="input min-h-24"
        aria-label="Feedback"
        placeholder={en ? "One cue for next time" : "Eén tip voor de volgende training"}
        value={body}
        maxLength={700}
        onChange={(e) => {
          setBody(e.target.value);
          setSent(false);
        }}
      />
      <button
        className="btn-primary w-full"
        disabled={busy || !ref || !body.trim()}
        onClick={() =>
          run(async () => {
            if (!ref) return;
            await (
              await openDb()
            )
              .from("coach_feedback")
              .insert({
                relation_id: relation,
                session_id: session,
                exercise_id: ref.exercise_id,
                exercise_position: ref.position,
                set_number: ref.set_number,
                body: body.trim(),
              })
              .throwOnError();
            setBody("");
            setSent(true);
          })
        }
      >
        {en ? "Send feedback" : "Feedback versturen"}
      </button>
      {sent && (
        <p role="status" className="text-sm text-primary">
          {en ? "Feedback sent" : "Feedback verstuurd"}
        </p>
      )}
      <button
        className="text-sm text-muted min-h-11"
        disabled={busy}
        onClick={() =>
          run(async () => {
            const table = (await openDb()).from("coach_checks");
            if (checked)
              await table
                .delete()
                .eq("relation_id", relation)
                .eq("session_id", session)
                .throwOnError();
            else
              await table
                .upsert(
                  { relation_id: relation, session_id: session },
                  { onConflict: "relation_id,session_id" },
                )
                .throwOnError();
          })
        }
      >
        {checked
          ? en
            ? "Reopen review"
            : "Beoordeling heropenen"
          : en
            ? "Mark as reviewed"
            : "Markeer als nagekeken"}
      </button>
      {alert}
    </section>
  );
}

function Player({ clip, en }: { clip: Clip; en: boolean }) {
  const [url, setUrl] = useState(""),
    [error, setError] = useState(false);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    if (!url) return;
    const expire = () => {
      if (Date.parse(clip.expires_at) <= Date.now()) {
        setUrl("");
        setError(true);
      }
    };
    const timer = setTimeout(expire, Math.max(0, Date.parse(clip.expires_at) - Date.now()));
    const hide = () => {
      if (document.hidden) setUrl("");
      else expire();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [url, clip.expires_at]);
  async function play() {
    const data = await openDb()
      .then((db) => db.from("coach_clips").select("mime,content").eq("id", clip.id).maybeSingle())
      .then((res) => res.data)
      .catch(() => null);
    if (!data) {
      setError(true);
      return;
    }
    setError(false);
    const buffer = Uint8Array.from(atob(data.content), (c) => c.charCodeAt(0));
    setUrl(URL.createObjectURL(new Blob([buffer], { type: data.mime })));
  }
  return (
    <div>
      {url ? (
        <>
          <video
            aria-label={en ? "Shared clip" : "Gedeeld fragment"}
            className="max-h-80 w-full"
            controls
            playsInline
            src={url}
            onError={() => setError(true)}
          />
          <button type="button" className="min-h-11 text-primary" onClick={() => setUrl("")}>
            {en ? "Close video" : "Video sluiten"}
          </button>
        </>
      ) : (
        <button type="button" onClick={play} className="min-h-11 font-semibold text-primary">
          {en ? "Watch video" : "Video bekijken"}
        </button>
      )}
      {error && <p>{en ? "Unavailable" : "Niet beschikbaar"}</p>}
    </div>
  );
}
export function Videos({
  session,
  coaches,
  clips: initialClips,
  exercises,
  en,
  view = false,
}: {
  session: string;
  coaches: Coach[];
  clips: Clip[];
  exercises: { id: string; name: string }[];
  en: boolean;
  view?: boolean;
}) {
  const { run, busy, alert } = useWrite(en, false);
  const [playable, ready] = useState(false);
  const [clips, setClips] = useState(initialClips);
  const [recipient, setRecipient] = useState(""),
    [item, setItem] = useState(""),
    [file, setFile] = useState<File>(),
    [warning, setWarning] = useState("");
  const selected = coaches.find((c) => c.id === recipient);
  if (!clips.length && (view || !coaches.length)) return null;
  return (
    <details className="card-flat p-4 mt-4 text-left text-sm" open={view}>
      <summary className="cursor-pointer font-semibold">
        {en ? "Video feedback" : "Videofeedback"} · {view ? clips.length : "Pilot"}
      </summary>
      {clips.map((c) => (
        <div key={c.id} className="mt-3 border-t border-line pt-3">
          <p>
            {exercises.find((e) => e.id === c.exercise_id)?.name ?? c.exercise_id} ·{" "}
            {coaches.find((x) => x.id === c.relation_id)?.name} · {en ? "Until" : "Tot"}{" "}
            {gymDay(c.expires_at)}
          </p>
          <Player clip={c} en={en} />
          {!view && (
            <button
              type="button"
              className="min-h-11 text-danger"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await (await openDb())
                    .from("coach_clips")
                    .delete()
                    .eq("id", c.id)
                    .select("id")
                    .single()
                    .throwOnError();
                  setClips((old) => old.filter((v) => v.id !== c.id));
                })
              }
            >
              {en ? "Delete video" : "Video verwijderen"}
            </button>
          )}
        </div>
      ))}
      {!view && (
        <div className="space-y-3 mt-3">
          <p className="text-muted">
            {en
              ? "One clip per exercise, up to 3 MB. Only you and the selected coach can view it for 7 days. Only film yourself."
              : "Eén fragment per oefening, maximaal 3 MB. Alleen jij en de gekozen coach kunnen het 7 dagen bekijken. Breng alleen jezelf in beeld."}
          </p>
          <select
            aria-label={en ? "Video exercise" : "Oefening voor video"}
            className="input"
            value={item}
            onChange={(e) => setItem(e.target.value)}
          >
            <option value="">{en ? "Choose exercise" : "Kies oefening"}</option>
            {exercises.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={recipient}
            aria-label={en ? "Video recipient" : "Ontvanger van video"}
            onChange={(e) => setRecipient(e.target.value)}
          >
            <option value="">{en ? "Choose one coach" : "Kies één coach"}</option>
            {coaches.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            aria-label={en ? "Choose video" : "Video kiezen"}
            disabled={busy}
            key={clips.length}
            type="file"
            className="w-full min-h-11"
            accept="video/mp4,video/quicktime,video/webm"
            onChange={(e) => {
              ready(false);
              const f = e.target.files?.[0];
              setFile(undefined);
              setWarning("");
              if (!f) return;
              if (
                f.size > 3 * 1024 * 1024 ||
                !f.size ||
                !["video/mp4", "video/quicktime", "video/webm"].includes(f.type)
              ) {
                setWarning(
                  en ? "Choose MP4, MOV or WebM up to 3 MB." : "Kies MP4, MOV of WebM tot 3 MB.",
                );
                return;
              }
              setFile(f);
            }}
          />
          {file && <ClipPreview file={file} en={en} onReady={ready} />}
          <button
            type="button"
            className="btn-primary w-full"
            disabled={!file || !item || !selected || busy || !playable}
            onClick={() =>
              run(async () => {
                if (!file || !selected || !playable) return;
                const content = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(String(reader.result).split(",")[1]);
                  reader.onerror = () => reject(Error());
                  reader.readAsDataURL(file);
                });
                const { data, error } = await (
                  await openDb()
                )
                  .from("coach_clips")
                  .insert({
                    session_id: session,
                    relation_id: selected.id,
                    exercise_id: item,
                    mime: file.type,
                    content,
                  })
                  .select(clipFields)
                  .single();
                if (error?.code === "23505") {
                  setWarning(
                    en
                      ? "Delete the previous video for this exercise first."
                      : "Wis eerst de vorige video van deze oefening.",
                  );
                  return;
                }
                if (error || !data) throw Error();
                setClips((old) => [...old, data]);
                setFile(undefined);
                setItem("");
                setRecipient("");
                setWarning("");
              })
            }
          >
            {(en ? "Share video" : "Video delen") +
              (selected ? (en ? " with " : " met ") + selected.name : "")}
          </button>
          {warning && (
            <p role="alert" className="text-warning">
              {warning}
            </p>
          )}
        </div>
      )}
      {alert}
    </details>
  );
}
