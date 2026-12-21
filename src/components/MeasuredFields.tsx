"use client";
import { useLang } from "./LangProvider";
import { useUnit } from "./UnitProvider";
import type { SetRow } from "@/lib/setEntry";
import { loadVolume, sideTotal, timed } from "@/lib/measurement";

export function MeasuredFields({
  row,
  edit,
  prefix,
}: {
  row: SetRow;
  edit: (patch: Partial<SetRow>) => void;
  prefix: string;
}) {
  const en = useLang() === "en";
  const unit = useUnit();
  const options = row.measurement === "distance" ? [250, 500, 1000, 2000] : [30, 45, 60, 90];
  function value(
    key: "elapsed_s" | "distance_m" | "left_reps" | "right_reps",
    label: string,
    min: number,
  ) {
    return (
      <label className="block min-w-0 text-xs font-medium text-muted">
        {label}
        <input
          id={prefix + "-" + key}
          aria-label={label}
          type="number"
          step={1}
          min={min}
          max={1000000}
          className="input mt-1 min-h-12 w-full min-w-0 text-center text-lg font-bold text-fg"
          inputMode="numeric"
          value={row[key] ?? ""}
          onFocus={(e) => e.currentTarget.select()}
          placeholder="–"
          onChange={(e) => edit({ [key]: e.target.value === "" ? null : Number(e.target.value) })}
        />
      </label>
    );
  }
  if (timed(row))
    return (
      <div className="space-y-2">
        <div
          className={"grid min-w-0 gap-2 " + (row.measurement === "distance" ? "grid-cols-2" : "")}
        >
          {row.measurement === "distance" &&
            value("distance_m", en ? "Distance (m)" : "Afstand (m)", 1)}
          {value(
            "elapsed_s",
            row.measurement === "time"
              ? en
                ? "Time (s)"
                : "Tijd (s)"
              : en
                ? "Time (s), optional"
                : "Tijd (s), optioneel",
            1,
          )}
        </div>
        <div className="grid grid-cols-4 gap-1">
          {options.map((n) => (
            <button
              type="button"
              className="min-h-11 rounded-xl bg-primary/10 text-xs font-semibold text-primary"
              key={n}
              onClick={() =>
                edit(row.measurement === "time" ? { elapsed_s: n } : { distance_m: n })
              }
            >
              {n} {row.measurement === "time" ? "s" : "m"}
            </button>
          ))}
        </div>
        {!!row.elapsed_s && row.elapsed_s >= 60 && (
          <p className="text-center text-sm text-muted">
            {Math.floor(row.elapsed_s / 60)} min {row.elapsed_s % 60} s
          </p>
        )}
      </div>
    );
  if (row.measurement !== "sides") return null;
  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-muted">
        {en ? "Weight per side" : "Gewicht per kant"} ({unit})
        <input
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          className="input mt-1 min-h-12 w-full text-center font-bold text-fg"
          value={row.weight}
          placeholder="0"
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => edit({ weight: e.target.value })}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        {value("left_reps", en ? "Left (reps)" : "Links (reps)", 0)}
        {value("right_reps", en ? "Right (reps)" : "Rechts (reps)", 0)}
      </div>
      {row.left_reps != null && row.left_reps !== row.right_reps && (
        <button
          type="button"
          className="min-h-11 w-full rounded-xl bg-primary/10 text-sm font-semibold text-primary"
          onClick={() => edit({ right_reps: row.left_reps })}
        >
          {en ? "Same on both sides" : "Beide kanten gelijk"} · {row.left_reps}
        </button>
      )}
    </div>
  );
}
export function LoadHint({ row }: { row: SetRow }) {
  const en = useLang() === "en",
    unit = useUnit();
  const mode = row.measurement;
  if (!mode || mode === "standard" || timed(row)) return null;
  const n = mode === "sides" ? sideTotal(row) : Number(row.reps);
  const weight = Number(row.weight);
  const total = loadVolume({ ...row, weight, reps: n });
  return (
    <p className="mt-2 text-xs leading-relaxed text-muted" aria-live="polite">
      {mode === "assisted"
        ? en
          ? "Less assistance at the same reps is progress. Assistance does not count towards volume."
          : "Minder hulp bij evenveel reps is vooruitgang. Hulpgewicht telt niet mee voor je volume."
        : mode === "added"
          ? en
            ? "Only added weight counts."
            : "Alleen het extra gewicht telt."
          : mode === "per_hand"
            ? en
              ? "Enter one dumbbell. Both hands count."
              : "Vul één dumbbell in. Beide handen tellen mee."
            : mode === "sides"
              ? en
                ? "Left and right reps are added."
                : "Links en rechts worden opgeteld."
              : en
                ? "Enter the combined weight once."
                : "Vul het gezamenlijke gewicht één keer in."}
      {total > 0 && n && (
        <strong className="mt-1 block text-sm text-fg">
          {mode === "per_hand" ? "2 × " : ""}
          {weight} {unit} × {n} = {Number(total.toFixed(3))} {unit}
        </strong>
      )}
    </p>
  );
}
