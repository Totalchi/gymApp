"use client";
import Image from "next/image";
import { useState } from "react";
import { ArrowDownToLine, FileSpreadsheet, History, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { example, readCsv } from "@/lib/importCsv";
import {
  checkArchive,
  counts,
  restorePreview,
  tables,
  type Backup,
  type Archive,
} from "@/lib/transfer";
import { allPages } from "@/lib/pages";
import { describeSet } from "@/lib/measurement";
import { gymDay } from "@/lib/training";
import { owner, prepare } from "@/lib/device";
function download(text: string, name: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: name.endsWith(".json") ? "application/json" : "text/csv" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error());
    reader.readAsDataURL(blob);
  });
}
type Csv = ReturnType<typeof readCsv> & { duplicates: number[] };
type Preview = ReturnType<typeof restorePreview>;
function Summary({ data, en }: { data: Archive; en: boolean }) {
  const rows = en
    ? [
        "Custom exercises",
        "Folders",
        "Routines",
        "Routine days",
        "Planned exercises",
        "Calendars",
        "Programs",
        "Workouts",
        "Sets",
        "Training targets",
        "Search names",
        "Favorites",
        "Machine labels",
        "Goals",
        "Body measurements",
        "Nutrition days",
        "Progress photos",
      ]
    : [
        "Eigen oefeningen",
        "Mappen",
        "Schema’s",
        "Schemadagen",
        "Geplande oefeningen",
        "Kalenders",
        "Programma’s",
        "Trainingen",
        "Sets",
        "Trainingsdoelen",
        "Zoeknamen",
        "Favorieten",
        "Toestellabels",
        "Doelen",
        "Lichaamsmetingen",
        "Voedingsdagen",
        "Voortgangsfoto’s",
      ];
  return (
    <dl className="grid grid-cols-2 gap-2 my-3">
      {tables.map((t, i) =>
        data[t].length ? (
          <div key={t} className="rounded-xl p-3 bg-surface2">
            <dt className="text-sm break-words text-muted">{rows[i]}</dt>
            <dd className="font-bold">{data[t].length}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}
export function Transfer({ account, en }: { account: string; en: boolean }) {
  const [tab, setTab] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState("");
  const [csv, setCsv] = useState<Csv>(),
    [restore, setRestore] = useState<Preview>(),
    [prefs, setPrefs] = useState(false),
    [result, setResult] = useState<Archive>();
  const [publishImages, setPublishImages] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const db = createClient();
  function clear() {
    setPublishImages(false);
    setCsv(undefined);
    setRestore(undefined);
    setPrefs(false);
    setError("");
    setStatus("");
    setConfirmed(false);
    setResult(undefined);
  }
  const retry = en
    ? "Action failed. Check your connection, file and account before retrying."
    : "Actie mislukt. Controleer je verbinding, bestand en account en probeer opnieuw.";
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (owner() !== account) throw Error();
      await task();
    } catch (e) {
      setStatus("");
      setError(
        e instanceof Error && e.message === "occupied"
          ? en
            ? "A different account must be empty before restoring."
            : "Een back-up van een ander account kan alleen naar een leeg account."
          : retry,
      );
    } finally {
      setBusy(false);
    }
  }
  async function snapshot() {
    const { data, error } = await db.rpc("training_archive");
    if (error || data?.account !== account) throw Error();
    return checkArchive(data);
  }
  async function backup() {
    const data = await snapshot(),
      photos: Record<string, string> = {};
    let size = 0;
    data.preferences.lang = en ? "en" : "nl";
    const images = data.exercises.flatMap((r) =>
      (r.image_urls as string[]).map((url) => {
        const prefix = db.storage.from("exercise-images").getPublicUrl("").data.publicUrl;
        if (!url.startsWith(prefix)) throw Error();
        return { key: url, path: url.slice(prefix.length), bucket: "exercise-images" };
      }),
    );
    const files = [
      ...data.progress_photos.map((r) => ({
        key: r.path,
        path: r.path,
        bucket: "gym-progress-private",
      })),
      ...images,
    ];
    for (const [i, r] of files.entries()) {
      setStatus((en ? "Photo " : "Foto ") + (i + 1) + " / " + files.length);
      if (
        !/^[a-z0-9-]+\/[a-z0-9-]+\.[a-z0-9]+$/i.test(r.path) ||
        (r.bucket === "gym-progress-private" && !r.path.startsWith(account + "/"))
      )
        throw Error();
      const { data: blob, error } = await db.storage.from(r.bucket).download(r.path);
      if (error || !blob) throw Error();
      size += blob.size;
      if (size > 88 * 1024 * 1024) {
        setError(
          en
            ? "Photos exceed 88 MB. No partial backup saved."
            : "Je foto’s zijn samen groter dan 88 MB. Er is geen onvolledige back-up bewaard.",
        );
        setStatus("");
        return;
      }
      if (!/^image\/(jpeg|png|webp|avif|heic|heif)$/.test(blob.type)) throw Error();
      photos[r.key] = await dataUrl(blob);
    }
    const file: Backup = { data, counts: counts(data), photos };
    const json = JSON.stringify(file);
    if (new Blob([json]).size > 128 * 1024 * 1024) {
      setError(en ? "Archive exceeds 128 MB." : "Back-up groter dan 128 MB.");
      setStatus("");
      return;
    }
    download(json, "GymApp-" + data.created.slice(0, 10) + ".json");
    setResult(data);
    setStatus(
      en
        ? "Download started. Keep your file private."
        : "Download gestart. Bewaar dit bestand privé.",
    );
  }
  async function inspect(file: File) {
    clear();
    if (file.size > (tab === 1 ? 10 : 128) * 1024 * 1024) {
      setError(en ? "File too large." : "Dit bestand is te groot.");
      return;
    }
    const text = await file.text();
    if (tab === 2) {
      const data = JSON.parse(text) as Backup;
      checkArchive(data.data);
      const preview = restorePreview(data, await snapshot());
      setRestore(preview);
      return;
    }
    const list = await allPages((a, b) =>
      db
        .from("exercises")
        .select("id,name")
        .or("owner_id.is.null,owner_id.eq." + account)
        .order("id")
        .range(a, b),
    );
    let parsed;
    try {
      parsed = readCsv(text, list, en);
    } catch {
      setError(
        en
          ? "Check the CSV headers, separator and quotes."
          : "Controleer de kolomnamen, scheidingstekens en aanhalingstekens van je CSV.",
      );
      return;
    }
    if (parsed.errors.length || parsed.unknown.length) {
      setCsv({ ...parsed, duplicates: [] });
      return;
    }
    const { data, error } = await db.rpc("import_training_csv", {
      p_rows: parsed.batches,
      p_save: false,
    });
    if (error || !Array.isArray(data?.duplicates)) throw Error();
    setCsv({ ...parsed, duplicates: data.duplicates });
  }
  async function refresh() {
    setConfirmed(false);
    try {
      await prepare(true);
    } catch {
      setStatus(
        (s) => s + (en ? " Refresh your offline copy." : " Vernieuw nog je offline kopie."),
      );
    }
  }
  async function importCsv() {
    if (!csv || !confirmed) return;
    const { data, error } = await db.rpc("import_training_csv", {
      p_rows: csv.batches,
      p_save: true,
    });
    if (error || !Number.isInteger(data?.saved)) throw Error();
    setStatus(en ? data.saved + " workouts imported." : "Trainingen geïmporteerd · " + data.saved);
    setCsv(undefined);
    await refresh();
  }
  async function recover() {
    if (!confirmed || !restore) return;
    const created: string[] = [],
      custom: string[] = [];
    const payload = structuredClone(restore.data);
    const files = [...restore.photos, ...(publishImages ? restore.exercisePhotos : [])];
    let sent = false;
    try {
      for (const [i, f] of files.entries()) {
        setStatus(
          (en ? "Restoring photos " : "Foto’s herstellen ") + (i + 1) + " / " + files.length,
        );
        const bytes = Uint8Array.from(atob(f.photo.split(",")[1]), (c) => c.charCodeAt(0));
        const type = f.photo.slice(5, f.photo.indexOf(";"));
        const bucket = db.storage.from("id" in f ? "exercise-images" : "gym-progress-private");
        const { error } = await bucket.upload(f.path, new Blob([bytes], { type }), {
          contentType: type,
          upsert: false,
        });
        if (error) throw Error();
        if ("id" in f) {
          custom.push(f.path);
          const img = f as Preview["exercisePhotos"][number];
          const exercise = payload.exercises.find((r) => r.id === img.id)!;
          (exercise.image_urls as string[])[img.index] = bucket.getPublicUrl(f.path).data.publicUrl;
        } else created.push(f.path);
      }
      sent = true;
      const {
        data,
        error,
        status: code,
      } = await db.rpc("restore_training_archive", { p_data: payload, p_preferences: prefs });
      if (error) {
        if (code >= 400 && code < 500) sent = false;
        throw Error();
      }
      if (!data || tables.some((t) => data[t] !== restore.data[t].length)) throw Error();
      if (prefs && ["nl", "en"].includes(String(payload.preferences.lang)))
        document.cookie = "lang=" + payload.preferences.lang + ";path=/;max-age=31536000";
      setResult(restore.data);
      setRestore(undefined);
      setStatus(en ? "Restored. Counts verified." : "Hersteld. Alle aantallen zijn gecontroleerd.");
      await refresh();
    } catch (e) {
      if (!sent) {
        if (created.length) await db.storage.from("gym-progress-private").remove(created);
        if (custom.length) await db.storage.from("exercise-images").remove(custom);
      }
      setRestore(undefined);
      throw e;
    }
  }
  const clean = csv && !csv.errors.length && !csv.unknown.length;
  const total = csv ? csv.batches.length - csv.duplicates.length : 0;
  const ready = !!(
    (clean && total > 0) ||
    (restore && (prefs || tables.some((t) => restore.data[t].length)))
  );
  return (
    <>
      <Link href="/settings" className="text-primary text-sm">
        ← {en ? "Settings" : "Instellingen"}
      </Link>
      <h1 className="mt-3 text-3xl font-bold">{en ? "Your data" : "Jouw gegevens"}</h1>
      <p className="mt-2 text-sm text-muted">
        {en
          ? "Sync all devices first. Only saved account data is included."
          : "Synchroniseer eerst je toestellen. Alleen gegevens die online zijn opgeslagen tellen mee."}
      </p>
      <div className="my-5 rounded-2xl bg-surface2 grid grid-cols-3 gap-1 p-1">
        {[ArrowDownToLine, FileSpreadsheet, History].map((Icon, i) => (
          <button
            type="button"
            className="py-3 px-1 text-xs font-semibold rounded-xl aria-pressed:bg-primary aria-pressed:text-primary-fg"
            key={i}
            aria-pressed={i === tab}
            disabled={busy}
            onClick={() => {
              setTab(i);
              clear();
            }}
          >
            <Icon className="mx-auto mb-1" size={18} />
            {
              (en
                ? ["Back up", "Import CSV", "Restore"]
                : ["Back-up", "CSV inlezen", "Herstellen"])[i]
            }
          </button>
        ))}
      </div>
      <section className="card-flat p-4 space-y-3 text-sm">
        {tab === 0 ? (
          <>
            <h2 className="font-bold text-lg">{en ? "Personal backup" : "Persoonlijke back-up"}</h2>
            <p>
              {en
                ? "Include workouts, routines, goals, notes, measurements, nutrition, private progress photos and settings. Includes uploaded exercise photos."
                : "Bewaar je trainingen, schema’s, doelen, notities, metingen, voeding, privévoortgangsfoto’s en instellingen. Ook foto’s van je eigen oefeningen zitten in het bestand."}
            </p>
            <p className="text-muted">
              {en
                ? "Unencrypted JSON. Store it privately. Excludes messages, account credentials, device-only data and sharing permissions. Up to 88 MB of photos."
                : "Het JSON-bestand is onversleuteld. Bewaar het privé. Berichten, aanmeldgegevens, lokale concepten en deelrechten blijven buiten de back-up. Maximaal 88 MB aan foto’s."}
            </p>
            <button className="btn-primary w-full" disabled={busy} onClick={() => run(backup)}>
              {en ? "Download backup" : "Back-up downloaden"}
            </button>
            <a
              href="/api/export"
              className="text-primary flex justify-center items-center min-h-11"
            >
              {en ? "Export workouts as CSV" : "Trainingen als CSV downloaden"} ↓
            </a>
          </>
        ) : (
          <>
            <h2 className="text-lg font-bold">
              {tab === 1
                ? en
                  ? "Import workouts"
                  : "Trainingen importeren"
                : en
                  ? "Restore from backup"
                  : "Back-up herstellen"}
            </h2>
            {tab === 1 ? (
              <>
                <p>
                  {en
                    ? "Use a GymApp CSV or the template. Use an exact exercise name and kg or lb."
                    : "Gebruik een GymApp-export of het voorbeeld. Vul de exacte oefennaam en kg of lb in."}
                </p>
                <p className="text-muted">
                  {en
                    ? "Without a timestamp, use one workout per day. Entries on one date with the same title form one workout. Maximum 10 MB."
                    : "Zonder tijdstip kun je één training per dag inlezen. Rijen met dezelfde datum en naam vormen samen één training. Maximaal 10 MB."}
                </p>
                <button
                  className="text-primary min-h-11"
                  disabled={busy}
                  onClick={() => download(example, "GymApp-voorbeeld.csv")}
                >
                  {en ? "Download template" : "Voorbeeld downloaden"} ↓
                </button>
              </>
            ) : (
              <p>
                {en
                  ? "Only missing items are added. Existing routines and workouts stay intact. Sharing stays off for restored sessions and photos. Another account must be empty."
                  : "Alleen ontbrekende gegevens worden toegevoegd. Bestaande schema’s en trainingen blijven intact. Herstelde trainingen en foto’s worden niet gedeeld. Een ander account moet leeg zijn."}
              </p>
            )}
            <label className="btn-ghost min-h-12 cursor-pointer flex items-center justify-center relative focus-within:ring-2 focus-within:ring-primary">
              {tab === 1
                ? en
                  ? "Choose CSV"
                  : "Kies CSV-bestand"
                : en
                  ? "Choose JSON"
                  : "Kies JSON-bestand"}
              <input
                key={tab}
                type="file"
                className="absolute inset-0 w-full opacity-0 cursor-pointer"
                disabled={busy}
                accept={tab === 1 ? ".csv,text/csv" : ".json,application/json"}
                onChange={(ev) => {
                  const file = ev.target.files?.[0];
                  ev.target.value = "";
                  if (file) void run(() => inspect(file));
                }}
              />
            </label>
            {csv && (
              <div className="space-y-3">
                {!!csv.unknown.length && (
                  <p role="alert" className="text-warning break-words">
                    {en
                      ? "Unknown or ambiguous exercises · "
                      : "Onbekende of dubbelzinnige oefeningen · "}
                    {csv.unknown.slice(0, 15).join(", ")}
                  </p>
                )}
                {!!csv.errors.length && (
                  <p role="alert" className="text-warning">
                    {en ? "Invalid or repeated rows · " : "Ongeldige of dubbele rijen · "}
                    {csv.errors.slice(0, 25).join(", ")}
                  </p>
                )}
                {!clean ? (
                  <p>
                    {en
                      ? "Fix the file and choose it again. Nothing imported."
                      : "Pas het bestand aan en kies het opnieuw. Er is niets geïmporteerd."}
                  </p>
                ) : (
                  <>
                    <h3 className="font-semibold">
                      {en ? "New workouts" : "Nieuwe trainingen"} · {total}
                    </h3>
                    <p>
                      {en ? "Possible duplicates skipped" : "Mogelijke dubbels overgeslagen"} ·{" "}
                      {csv.duplicates.length}
                    </p>
                    <div className="max-h-72 overflow-auto divide-y divide-line">
                      {csv.batches.map((b, i) => (
                        <details key={i} className="py-2">
                          <summary className="cursor-pointer py-2 break-words">
                            {gymDay(b.time)} · {b.name} · {b.sets.length}{" "}
                            {b.sets.length === 1 ? "set" : "sets"}{" "}
                            {csv.duplicates.includes(i) ? (en ? "(skip)" : "(overslaan)") : ""}
                          </summary>
                          {b.sets.map((s, j) => (
                            <p key={j} className="text-muted py-1 break-words">
                              {s.exercise_name} · {describeSet(s, "kg", en)} · {s.set_type}
                            </p>
                          ))}
                        </details>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            {restore && (
              <>
                <h3 className="font-semibold">
                  {en ? "To restore" : "Te herstellen"} · {restore.data.created.slice(0, 10)}
                </h3>
                <Summary data={restore.data} en={en} />
                {!!restore.exercisePhotos.length && (
                  <div className="p-3 bg-surface2 rounded-xl">
                    <p>
                      {en
                        ? "Custom exercise photos retain their original links by default. Progress photos always stay private."
                        : "Foto’s van eigen oefeningen behouden standaard hun originele links. Voortgangsfoto’s blijven altijd privé."}
                    </p>
                    <label className="mt-2 flex gap-2">
                      <input
                        type="checkbox"
                        checked={publishImages}
                        disabled={busy}
                        onChange={(ev) => {
                          setPublishImages(ev.target.checked);
                          setConfirmed(false);
                        }}
                      />
                      {en
                        ? "Upload these exercise photos again with public links"
                        : "Deze oefenfoto’s opnieuw uploaden met openbare links"}
                    </label>
                    {publishImages && (
                      <div className="flex overflow-x-auto gap-2">
                        {restore.exercisePhotos.map((f) => (
                          <Image
                            unoptimized
                            width={80}
                            height={80}
                            key={f.path}
                            className="size-20 rounded-lg object-cover mt-2"
                            alt={en ? "Exercise photo" : "Oefenfoto"}
                            src={f.photo}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {!tables.some((t) => restore.data[t].length) && (
                  <p>{en ? "No missing records." : "Er ontbreken geen gegevens."}</p>
                )}
                <label className="flex items-center min-h-11 gap-2">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={prefs}
                    onChange={(e) => {
                      setPrefs(e.target.checked);
                      setConfirmed(false);
                    }}
                  />
                  {en
                    ? "Also replace language, weight unit and nutrition goals"
                    : "Ook taal, gewichtseenheid en voedingsdoelen vervangen"}
                </label>
              </>
            )}
            {ready && (
              <>
                <label className="flex gap-2 items-center min-h-11">
                  <input
                    className="size-5 shrink-0"
                    type="checkbox"
                    disabled={busy}
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />
                  {en ? "I checked the preview" : "Ik heb het voorbeeld gecontroleerd"}
                </label>
                <button
                  disabled={busy || !confirmed}
                  className="btn-primary w-full disabled:opacity-40"
                  onClick={() => run(tab === 1 ? importCsv : recover)}
                >
                  {tab === 1
                    ? en
                      ? "Import workouts"
                      : "Trainingen toevoegen"
                    : en
                      ? "Restore now"
                      : "Nu herstellen"}
                </button>
              </>
            )}
          </>
        )}
        {busy && <p className="text-muted">{en ? "Working…" : "Bezig…"}</p>}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        {status && (
          <p role="status" className="flex gap-2 text-primary items-center">
            {!busy && <CheckCircle2 size={18} />}
            {status}
          </p>
        )}
        {result && <Summary data={result} en={en} />}
        {!busy && tab !== 0 && status && (
          <a href="/history" className="inline-flex items-center text-primary min-h-11">
            {en ? "View history" : "Bekijk historiek"} →
          </a>
        )}
      </section>
    </>
  );
}
