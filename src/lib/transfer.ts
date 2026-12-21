import { validSnapshot } from "./program";
export const tables = [
  "exercises",
  "routine_folders",
  "routines",
  "routine_days",
  "routine_exercises",
  "routine_calendar",
  "routine_programs",
  "workout_sessions",
  "workout_sets",
  "workout_targets",
  "exercise_aliases",
  "exercise_favorites",
  "exercise_contexts",
  "goals",
  "body_metrics",
  "nutrition_logs",
  "progress_photos",
] as const;
export type Table = (typeof tables)[number];
type Row = {
  id: string;
  session_id: string;
  exercise_id: string;
  routine_id: string;
  day_id: string;
  log_date: string;
  path: string;
  [k: string]: unknown;
};
export type Archive = Record<Table, Row[]> & {
  format: "gymapp-v1";
  account: string;
  created: string;
  preferences: Record<string, unknown>;
};
export type Backup = {
  data: Archive;
  counts: Record<Table, number>;
  photos: Record<string, string>;
};
export function counts(data: Archive) {
  return Object.fromEntries(tables.map((t) => [t, data[t].length])) as Record<Table, number>;
}
const ident = (t: Table, row: Row) =>
  t === "exercise_contexts"
    ? row.session_id + "/" + row.exercise_id
    : t === "exercise_aliases" || t === "exercise_favorites"
      ? row.exercise_id
      : t === "routine_programs" || t === "routine_calendar"
        ? row.routine_id
        : t === "workout_targets"
          ? row.session_id
          : t === "nutrition_logs"
            ? row.log_date
            : row.id;
export function checkArchive(data: Archive) {
  if (
    data?.format !== "gymapp-v1" ||
    !data.account ||
    !Number.isFinite(Date.parse(data.created)) ||
    !data.preferences
  )
    throw Error();
  for (const t of tables) {
    if (!Array.isArray(data[t])) throw Error();
    const keys = new Set<string>();
    for (const row of data[t]) {
      const key = ident(t, row);
      if (typeof key !== "string" || !key || keys.has(key)) throw Error();
      keys.add(key);
    }
  }
  for (const r of data.routine_programs)
    if (
      !Array.isArray(r.weeks) ||
      !r.weeks.length ||
      r.weeks.some((w) => !w || typeof w !== "object")
    )
      throw Error();
  for (const r of data.workout_targets)
    if (!validSnapshot(r.plan as Parameters<typeof validSnapshot>[0])) throw Error();
  return data;
}
function migrate(a: Archive, owner: string) {
  const ids = new Map<string, string>();
  for (const t of tables)
    for (const r of a[t])
      if (r.id) ids.set(r.id, (t === "exercises" ? "custom_" : "") + crypto.randomUUID());
  function mapValue(v: unknown, k = ""): unknown {
    if (typeof v === "string" && (k === "id" || k.endsWith("_id") || k === "day"))
      return ids.get(v) ?? v;
    if (Array.isArray(v)) return v.map((x) => mapValue(x));
    if (v && typeof v === "object")
      return Object.fromEntries(
        Object.entries(v).map(([field, x]) => [ids.get(field) ?? field, mapValue(x, field)]),
      );
    return v;
  }
  const next = mapValue(a) as Archive;
  next.account = owner;
  return next;
}
export function restorePreview(file: Backup, current: Archive) {
  checkArchive(file.data);
  checkArchive(current);
  const a = file.data;
  for (const t of tables) if (file.counts[t] !== a[t].length) throw Error();
  const portable = a.account !== current.account;
  if (portable && tables.some((t) => current[t].length)) throw Error("occupied");
  const data = portable ? migrate(a, current.account) : structuredClone(a);
  const keep = (t: Table, pred: (r: Row) => boolean) => {
    data[t] = data[t].filter(pred);
  };
  for (const t of tables) {
    const existing = new Set(current[t].map((r) => ident(t, r)));
    keep(t, (r) => !existing.has(ident(t, r)));
  }
  // Keep current workouts and routines entirely intact, including their child rows.
  const parents = (t: Table) => new Set(data[t].map((r) => r.id));
  const routines = parents("routines"),
    sessions = parents("workout_sessions");
  keep("routine_days", (r) => routines.has(r.routine_id));
  const days = parents("routine_days");
  keep("routine_exercises", (r) => days.has(r.day_id));
  for (const t of ["routine_calendar", "routine_programs"] as const)
    keep(t, (r) => routines.has(r.routine_id));
  for (const t of ["workout_sets", "workout_targets", "exercise_contexts"] as const)
    keep(t, (r) => sessions.has(r.session_id));
  function image(key: string) {
    const photo = file.photos[key];
    if (
      typeof photo !== "string" ||
      !/^data:image\/(jpeg|png|webp|avif|heic|heif);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)
    )
      throw Error();
    const ext = photo.slice(11, photo.indexOf(";")).replace("jpeg", "jpg");
    return { path: current.account + "/" + crypto.randomUUID() + "." + ext, photo };
  }
  const photos = data.progress_photos.map((r) => {
    const f = image(r.path);
    r.path = f.path;
    return f;
  });
  const exercisePhotos = data.exercises.flatMap((r) => {
    const urls = r.image_urls ?? [];
    if (!Array.isArray(urls)) throw Error();
    return urls.map((url, i) => {
      if (
        typeof url !== "string" ||
        !url.startsWith("https://") ||
        !url.includes("/storage/v1/object/public/exercise-images/")
      )
        throw Error();
      return { ...image(url), id: r.id, index: i };
    });
  });
  return { data, photos, exercisePhotos, portable };
}
