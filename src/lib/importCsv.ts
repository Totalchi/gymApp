import { SET_TYPES, type SetType } from "./types";
import { type Mode, timed } from "./measurement";
import { gymDay, validPerformedSet } from "./training";
import { toKg } from "./units";
export const example =
  "datum,dag,oefening,set,type,reps,gewicht,opslageenheid\n2026-01-15,Full body,Leg Press,1,normal,10,75,kg\n2026-01-15,Full body,Leg Press,2,normal,8,80,kg";
function parse(raw: string) {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const sep = text.split("\n", 1)[0].includes(";") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === sep || c === "\n") {
      row.push(field.trim());
      field = "";
      closed = false;
      if (c === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (!closed && c === '"' && !field) quoted = true;
    else if (closed || c === '"' || c === "\0") throw Error("CSV");
    else field += c;
  }
  if (quoted) throw Error("CSV");
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
function numeric(raw: string, int = false) {
  if (!raw) return null;
  const n = Number(raw.replace(",", "."));
  if (!/^\d+(?:[.,]\d+)?$/.test(raw) || n > 2147483647 || (int && !Number.isInteger(n)))
    throw Error();
  return n;
}
type Entry = {
  exercise_id: string;
  exercise_name: string;
  set_number: number;
  position: number;
  weight: number | null;
  reps: number | null;
  set_type: SetType;
  measurement: Mode;
  input_unit: string | null;
  one_rep_max: number | null;
  rir: number | null;
  unilateral: boolean;
  elapsed_s: number | null;
  distance_m: number | null;
  left_reps: number | null;
  right_reps: number | null;
};
export type Batch = {
  source: string;
  time: string;
  dateOnly: boolean;
  name: string;
  seconds: number | null;
  sets: Entry[];
};
const clean = (s: string) => s.replace(/^'(?=[=+@\-])/, "");
export function readCsv(raw: string, catalog: { id: string; name: string }[], en = false) {
  const [head, ...lines] = parse(raw);
  const header = head?.map((h) => h.toLowerCase());
  if (
    !header ||
    !lines.length ||
    lines.length > 50000 ||
    new Set(header).size !== header.length ||
    !["datum", "dag", "oefening", "set", "reps", "gewicht"].every((h) => header.includes(h))
  )
    throw Error(
      en
        ? "Use the template columns (1–50,000 rows)."
        : "Gebruik de kolommen van het voorbeeld (1–50.000 rijen).",
    );
  const ids = new Map(catalog.map((e) => [e.id, e]));
  const names = new Map<string, string | null>();
  for (const e of catalog) {
    const name = e.name.trim().toLowerCase();
    names.set(name, names.has(name) ? null : e.id);
  }
  const sessions = new Map<string, Batch>(),
    unknown = new Set<string>(),
    errors: number[] = [],
    seen = new Set<string>(),
    positions = new Map<string, Map<string, number>>();
  lines.forEach((cols, i) => {
    try {
      if (cols.length !== header.length) throw Error();
      const get = (k: string) => cols[header.indexOf(k)] ?? "";
      const date = get("datum"),
        name = clean(get("dag")),
        time = get("tijdstip") || date + "T12:00:00Z";
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(time) ||
        !Number.isFinite(Date.parse(time)) ||
        gymDay(time) !== date ||
        name.length > 250
      )
        throw Error();
      const id = get("oefening_id"),
        title = clean(get("oefening"));
      const found = id ? ids.get(id)?.id : names.get(title.toLowerCase());
      if (!found) {
        unknown.add(title || id || "?");
        return;
      }
      const source = get("training_id"),
        key = source || JSON.stringify([time, name]);
      const seconds = numeric(get("duur_seconden"), true);
      const batch: Batch = sessions.get(key) ?? {
        source,
        time,
        dateOnly: !get("tijdstip"),
        name,
        seconds,
        sets: [],
      };
      if (time !== batch.time || name !== batch.name || seconds !== batch.seconds) throw Error();
      const order = positions.get(key) ?? new Map<string, number>();
      if (!order.has(found)) order.set(found, order.size);
      positions.set(key, order);
      const position = numeric(get("positie"), true) ?? order.get(found)!;
      const unit = get("opslageenheid") || "kg",
        input = get("invoereenheid") || (header.includes("invoereenheid") ? null : unit);
      if (
        (unit !== "lb" && unit !== "kg") ||
        (input && input !== "kg" && input !== "lb") ||
        !["", "0", "1"].includes(get("eenzijdig"))
      )
        throw Error();
      const s: Entry = {
        exercise_id: found,
        exercise_name: ids.get(found)!.name,
        set_number: numeric(get("set"), true) ?? 0,
        position,
        weight: toKg(numeric(get("gewicht")), unit),
        one_rep_max: toKg(numeric(get("1rm")), unit),
        rir: numeric(get("rir")),
        unilateral: get("eenzijdig") === "1",
        reps: numeric(get("reps"), true),
        set_type: (get("type") || "normal") as SetType,
        input_unit: input,
        measurement: (get("meetwijze") || "standard") as Mode,
        elapsed_s: numeric(get("tijd_seconden"), true),
        distance_m: numeric(get("afstand_m"), true),
        left_reps: numeric(get("links_reps"), true),
        right_reps: numeric(get("rechts_reps"), true),
      };
      const setKey = JSON.stringify([key, found, position, s.set_number]);
      if (
        !s.set_number ||
        seen.has(setKey) ||
        !SET_TYPES.includes(s.set_type) ||
        !validPerformedSet(s) ||
        (timed(s) && s.one_rep_max != null) ||
        batch.sets.length >= 2000
      )
        throw Error();
      seen.add(setKey);
      batch.sets.push(s);
      sessions.set(key, batch);
    } catch {
      errors.push(i + 2);
    }
  });
  if (sessions.size > 5000)
    throw Error(en ? "Maximum 5,000 workouts." : "Maximaal 5.000 trainingen.");
  return { batches: Array.from(sessions.values()), errors, unknown: Array.from(unknown) };
}
