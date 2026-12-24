"use client";
import {
  labelFor,
  modes,
  describeSet,
  special,
  timed,
  isStandard,
  type Mode,
} from "@/lib/measurement";
import { MeasuredFields, LoadHint } from "./MeasuredFields";
import { toKg } from "@/lib/units";
import { computeRir } from "@/lib/rir";
import { useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Flame,
  Minus,
  Plus,
  Repeat2,
  SlidersHorizontal,
  Trash2,
  Undo2,
} from "lucide-react";
import { useLang, useT } from "./LangProvider";
import { useUnit } from "./UnitProvider";
import { SET_TYPES, type SetType } from "@/lib/types";
import { changeValue, repOptions, type SetRow } from "@/lib/setEntry";

export function StepField({
  id,
  name,
  label,
  value,
  onChange,
  increment = 1,
  min = 0,
  placeholder,
  onFocus,
  onEnter,
  decimal = false,
}: {
  id?: string;
  name?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  increment?: number;
  min?: number;
  placeholder?: string;
  onFocus?: () => void;
  onEnter?: () => void;
  decimal?: boolean;
}) {
  const en = useLang() === "en";
  const step = (direction: number) => {
    onFocus?.();
    onChange(changeValue(value, direction * increment, min));
  };
  const button = (dir: number) => (
    <button
      type="button"
      className="grid h-12 w-11 shrink-0 place-items-center rounded-xl text-primary transition active:bg-primary/20 disabled:text-faint/40"
      aria-label={
        (dir > 0 ? (en ? "Increase " : "Verhoog ") : en ? "Decrease " : "Verlaag ") +
        label +
        " " +
        increment
      }
      disabled={dir < 0 && Number(value) <= min}
      onClick={() => step(dir)}
    >
      {dir === 1 ? <Plus size={19} /> : <Minus size={19} />}
    </button>
  );
  return (
    <div className="step-field flex min-w-0 items-center rounded-xl border border-line bg-canvas focus-within:border-primary">
      {button(-1)}
      <input
        id={id}
        name={name}
        type="number"
        step={decimal ? "any" : "1"}
        min={min}
        inputMode={decimal ? "decimal" : "numeric"}
        aria-label={label}
        value={value}
        required={!!name && min > 0}
        placeholder={placeholder}
        onInput={(e) => e.currentTarget.setCustomValidity("")}
        onChange={(e) => onChange(e.currentTarget.value)}
        onFocus={(e) => {
          e.currentTarget.select();
          onFocus?.();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        className="h-12 w-full min-w-0 bg-transparent text-center text-lg font-bold tabular-nums outline-none placeholder:text-faint"
      />
      {button(1)}
    </div>
  );
}

export function SetEditor({
  rows,
  previous,
  targetRir,
  target,
  gi,
  editing,
  step,
  onStep,
  onChange,
  onMode,
  onApply,
  onSelectWeight,
  onCheck,
  onAdd,
  onRemove,
  onWarmup,
  onRepeat,
  onCopy,
}: {
  rows: SetRow[];
  previous: { weight: number | null; reps: number | null }[];
  targetRir?: number | null;
  target: string | null;
  gi: number;
  editing: boolean;
  step: number;
  onStep: (n: number) => void;
  onChange: (si: number, patch: Partial<SetRow>) => void;
  onApply: (si: number) => void;
  onMode: (si: number, mode: Mode) => void;
  onSelectWeight: (si: number) => void;
  onCheck: (si: number) => boolean;
  onAdd: () => void;
  onRemove: (si: number) => void;
  onWarmup: () => void;
  onRepeat: (delta: number) => void;
  onCopy: (si: number, field: "weight" | "both" | "reps") => void;
}) {
  const en = useLang() === "en",
    t = useT(),
    unit = useUnit();
  const [chosen, setChosen] = useState<number | null>(null);
  const [invalid, setInvalid] = useState<number | null>(null);
  // Zelden nodig tijdens het loggen; blijft open voor deze oefening als je het opent.
  const [options, setOptions] = useState(false);
  const open = rows.findIndex((s) => !s.completed);
  const active =
    chosen === -1
      ? -1
      : chosen != null && rows[chosen]
        ? chosen
        : open >= 0
          ? open
          : editing && rows.length
            ? 0
            : -1;
  const last = rows.at(-1);
  const repeat =
    last &&
    last.setType === "normal" &&
    !special(last) &&
    open < 0 &&
    Number.isInteger(Number(last.reps)) &&
    Number(last.reps) > 0 &&
    Number(last.weight) >= 0;
  const weights = unit === "kg" ? [0.5, 1, 1.25, 2.5, 5, 10] : [1, 2.5, 5, 10, 20];
  const kinds: Record<SetType, string> = {
    normal: "Set",
    warmup: en ? "Warm-up" : "Opwarming",
    drop: "Dropset",
    failure: "Failure",
  };
  const summary = (r: SetRow) =>
    !isStandard(r)
      ? describeSet(
          {
            ...r,
            weight: toKg(r.weight ? Number(r.weight) : null, unit),
            reps: r.reps ? Number(r.reps) : null,
          },
          unit,
          en,
        )
      : (r.weight ? r.weight + " " + unit + " × " : "") +
        (r.reps || "—") +
        (r.weight ? "" : " reps");
  function show(si: number | null, scroll = true) {
    setChosen(si);
    setInvalid(null);
    if (scroll && si != null)
      requestAnimationFrame(() =>
        document.getElementById("entry-" + gi + "-" + si)?.scrollIntoView({ block: "nearest" }),
      );
  }
  function check(si: number) {
    const completed = rows[si].completed;
    if (onCheck(si)) {
      show(completed ? si : null, false);
    } else {
      show(si);
      setInvalid(si);
      requestAnimationFrame(() => {
        const s = rows[si];
        if (special(s)) {
          const key =
            s.measurement === "sides"
              ? s.left_reps == null
                ? "left_reps"
                : "right_reps"
              : s.measurement === "distance" && !s.distance_m
                ? "distance_m"
                : "elapsed_s";
          document.getElementById("measure-" + gi + "-" + si + "-" + key)?.focus();
          return;
        }
        const field = Number(s.weight) < 0 ? "weight" : Number(s.rir) < 0 ? "rir" : "reps";
        document.getElementById(field + "-" + gi + "-" + si)?.focus();
      });
    }
  }
  return (
    <div className="space-y-1 px-2 pb-2 pt-1.5 sm:p-3">
      {rows.map((row, si) => {
        const estimate =
          Number(row.oneRm) > 0
            ? computeRir({
                weight: Number(row.weight),
                reps: Number(row.reps),
                oneRepMax: Number(row.oneRm),
              })?.rir
            : null;
        const working = rows.slice(0, si).filter((x) => x.setType !== "warmup").length;
        const before = rows
          .slice(0, si)
          .findLast(
            (x) =>
              x.setType === "normal" &&
              x.completed &&
              (x.measurement ?? "standard") === (row.measurement ?? "standard"),
          );
        const prev = !isStandard(row) || row.setType === "warmup" ? undefined : previous[working];
        const copy =
          before && row.setType === "normal"
            ? { weight: before.weight, reps: before.reps }
            : prev?.reps
              ? { weight: String(prev.weight ?? ""), reps: String(prev.reps) }
              : null;
        const label = row.setType === "normal" ? "Set " + (working + 1) : kinds[row.setType];
        const edit = (patch: Partial<SetRow>) => {
          setInvalid(null);
          onChange(si, patch);
        };
        const following = rows.slice(si + 1).filter((r) => !r.completed && r.setType === "normal");
        const checkProps = {
          "aria-label": t("log.check") + " " + (si + 1),
          "aria-pressed": row.completed,
          onClick: () => check(si),
        };
        const id = "entry-" + gi + "-" + si;
        if (si !== active)
          return (
            <div key={si} id={id} className="flex items-center gap-1 border-b border-line/60">
              <button
                type="button"
                aria-label={(en ? "Edit " : "Bewerk ") + label + " · " + summary(row)}
                onClick={() => show(si)}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-2 text-sm"
              >
                <span className="text-muted">{label}</span>
                <strong className="ml-auto min-w-0 break-words tabular-nums">{summary(row)}</strong>
                {row.rir !== "" && <span className="text-xs text-muted">RIR {row.rir}</span>}
              </button>
              <button
                type="button"
                {...checkProps}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-muted"
              >
                <span
                  className={
                    "grid size-8 place-items-center rounded-full " +
                    (row.completed ? "bg-success/15 text-success" : "border border-line")
                  }
                >
                  <Check size={17} />
                </span>
              </button>
            </div>
          );
        return (
          <div
            key={si}
            id={id}
            className="set-editor scroll-my-2 rounded-2xl bg-primary/[.06] px-2 pb-2 ring-1 ring-inset ring-primary/25 sm:px-3 sm:pb-3"
          >
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-1">
              <label className="relative inline-flex min-h-11 items-center gap-1 text-sm font-bold text-primary focus-within:outline">
                {label}
                <ChevronDown size={14} />
                <select
                  aria-label={en ? "Set type" : "Soort set"}
                  value={row.setType}
                  onChange={(e) => edit({ setType: e.target.value as SetType })}
                  className="absolute inset-0 w-full cursor-pointer opacity-0"
                >
                  {SET_TYPES.map((kind) => (
                    <option key={kind} value={kind}>
                      {kinds[kind]}
                    </option>
                  ))}
                </select>
              </label>
              {!special(row) && target && row.setType === "normal" && (
                <span className="text-xs text-muted">
                  {en ? "Goal" : "Doel"} {target}
                </span>
              )}
              {!special(row) && copy && !row.completed && (
                <button
                  type="button"
                  onClick={() => edit({ ...copy, rir: "" })}
                  title={t("log.copy")}
                  className="flex min-h-11 items-center gap-1 text-xs font-medium text-primary"
                >
                  <Copy size={14} />
                  {before && row.setType === "normal"
                    ? en
                      ? "Last set"
                      : "Laatste set"
                    : en
                      ? "Last time"
                      : "Vorige keer"}{" "}
                  {copy.weight ? copy.weight + "×" : ""}
                  {copy.reps}
                </button>
              )}
              <button
                type="button"
                aria-label={en ? "Set options" : "Setopties"}
                aria-expanded={options}
                aria-controls={options ? "options-" + gi : undefined}
                onClick={() => setOptions(!options)}
                className="ml-auto flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl text-xs font-semibold text-muted aria-expanded:bg-primary/10 aria-expanded:text-primary"
              >
                {!isStandard(row) && labelFor(row.measurement ?? "standard", en)}
                <SlidersHorizontal size={17} />
              </button>
              {row.completed && (
                <button
                  type="button"
                  onClick={() => show(open < 0 ? -1 : null, false)}
                  className="min-h-11 text-sm font-semibold text-primary"
                >
                  {t("common.done")}
                </button>
              )}
            </div>
            {options && (
              <div id={"options-" + gi} className="mb-2">
                <label className="relative mb-2 flex min-h-11 items-center justify-between gap-2 rounded-xl bg-canvas px-3 text-xs font-medium text-muted focus-within:ring-2 focus-within:ring-primary">
                  <span>{en ? "Track" : "Meten"}</span>
                  <span className="flex items-center gap-1 text-right font-semibold text-primary">
                    {labelFor(row.measurement ?? "standard", en)} <ChevronDown size={14} />
                  </span>
                  <select
                    aria-label={en ? "Measurement" : "Meetwijze"}
                    disabled={row.completed}
                    className="absolute inset-0 w-full cursor-pointer opacity-0"
                    value={row.measurement ?? "standard"}
                    onChange={(e) => {
                      setInvalid(null);
                      onMode(si, e.target.value as Mode);
                    }}
                  >
                    {modes.map((m) => (
                      <option key={m} value={m}>
                        {labelFor(m, en)}
                      </option>
                    ))}
                  </select>
                </label>
                {!special(row) && (
                  <>
                    <label className="relative mb-2 flex min-h-11 items-center justify-between gap-2 rounded-xl bg-canvas px-3 text-xs font-medium text-muted focus-within:ring-2 focus-within:ring-primary">
                      <span>{en ? "Step of the ± buttons" : "Stap van de ± knoppen"}</span>
                      <span className="flex items-center gap-1 font-semibold text-primary">
                        ±{step} {unit} <ChevronDown size={14} />
                      </span>
                      <select
                        className="absolute inset-0 w-full cursor-pointer opacity-0"
                        aria-label={en ? "Weight increment" : "Gewichtsstap"}
                        value={step}
                        onChange={(e) => onStep(Number(e.target.value))}
                      >
                        {weights.map((n) => (
                          <option key={n} value={n}>
                            ±{n} {unit}
                          </option>
                        ))}
                      </select>
                    </label>
                    {row.setType === "normal" &&
                      isStandard(row) &&
                      following.some(isStandard) &&
                      (row.weight || row.reps) && (
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-xs text-muted">
                          <span className="inline-flex items-center gap-1">
                            <Copy size={13} />
                            {en ? "Next sets" : "Volgende sets"}
                          </span>
                          <div className="flex items-center">
                            {(["weight", "reps", "both"] as const).map((field) => {
                              const label =
                                field === "both"
                                  ? en
                                    ? "Both"
                                    : "Beide"
                                  : field === "weight"
                                    ? unit
                                    : "Reps";
                              return (
                                <button
                                  type="button"
                                  key={field}
                                  disabled={
                                    (field !== "reps" && !row.weight) ||
                                    (field !== "weight" && !row.reps)
                                  }
                                  className="min-h-11 min-w-11 rounded-lg px-2 font-semibold text-primary disabled:opacity-40 active:bg-primary/15"
                                  onClick={() => onCopy(si, field)}
                                  aria-label={
                                    (en
                                      ? "Copy to next sets · "
                                      : "Kopieer naar volgende sets · ") + label
                                  }
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                  </>
                )}
              </div>
            )}
            {special(row) ? (
              <MeasuredFields row={row} edit={edit} prefix={"measure-" + gi + "-" + si} />
            ) : (
              <>
                <div className="set-values grid grid-cols-2 items-end gap-2">
                  <div className="min-w-0">
                    <div className="mb-1 flex min-h-8 items-center justify-between text-xs text-muted">
                      <span className="font-semibold">
                        {unit.toUpperCase()}{" "}
                        {row.measurement === "added"
                          ? "+"
                          : row.measurement === "assisted"
                            ? en
                              ? "assist"
                              : "hulp"
                            : ""}
                      </span>
                    </div>
                    <StepField
                      id={"weight-" + gi + "-" + si}
                      decimal
                      label={unit}
                      increment={step}
                      value={row.weight}
                      placeholder="0"
                      onChange={(weight) => edit({ weight })}
                      onFocus={() => onSelectWeight(si)}
                      onEnter={() => document.getElementById("reps-" + gi + "-" + si)?.focus()}
                    />
                  </div>
                  <div className="min-w-0">
                    <span className="mb-1 flex min-h-9 items-center text-xs font-semibold uppercase text-muted">
                      {t("wk.reps")}
                    </span>
                    <StepField
                      id={"reps-" + gi + "-" + si}
                      label={t("wk.reps")}
                      min={1}
                      value={row.reps}
                      placeholder="–"
                      onChange={(reps) => edit({ reps })}
                      onEnter={() => {
                        if (!row.completed) check(si);
                        else document.getElementById("reps-" + gi + "-" + si)?.blur();
                      }}
                    />
                  </div>
                </div>
                {!row.reps && (
                  <div className="mt-2 grid grid-cols-5 gap-1">
                    {repOptions(row.setType === "normal" ? target : null).map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={n + " reps"}
                        className="min-h-11 rounded-xl bg-surface2 text-sm font-semibold text-primary"
                        onClick={() => edit({ reps: String(n) })}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            <LoadHint row={row} />
            {!isStandard(row) &&
              !row.completed &&
              row.setType === "normal" &&
              following.length > 0 && (
                <button
                  type="button"
                  className="mt-1 flex min-h-11 w-full items-center justify-center gap-1 rounded-xl text-sm font-semibold text-primary"
                  onClick={() => onApply(si)}
                >
                  <Copy size={15} />
                  {en ? "Copy to next open sets" : "Kopieer naar volgende open sets"} (
                  {following.length})
                </button>
              )}
            {invalid === si && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {timed(row)
                  ? en
                    ? "Enter positive whole numbers."
                    : "Vul positieve gehele getallen in."
                  : row.measurement === "sides"
                    ? en
                      ? "Check weight and both rep counts. At least one rep is required."
                      : "Controleer gewicht en beide kanten. Doe minstens één herhaling."
                    : isStandard(row)
                      ? t("log.invalid")
                      : en
                        ? "Enter a positive weight and whole reps."
                        : "Vul een positief gewicht en hele herhalingen in."}
              </p>
            )}
            <div className="mt-2 flex items-center gap-2">
              {!timed(row) && (
                <label className="rir-field flex h-11 shrink-0 items-center gap-1 rounded-xl border border-line bg-canvas px-2 text-xs text-muted">
                  RIR
                  <input
                    id={"rir-" + gi + "-" + si}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    aria-label="RIR"
                    aria-describedby={"rir-help-" + gi + "-" + si}
                    title={en ? "Reps in reserve (optional)" : "Herhalingen in reserve (optioneel)"}
                    onFocus={(e) => e.currentTarget.select()}
                    value={row.rir}
                    onChange={(e) => edit({ rir: e.target.value })}
                    placeholder="–"
                    className="h-full w-11 text-center text-base font-semibold text-fg"
                  />
                </label>
              )}
              <button
                type="button"
                {...checkProps}
                className={
                  "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-2 text-sm font-bold active:scale-[.98] " +
                  (row.completed ? "bg-success/10 text-success" : "bg-primary text-primary-fg")
                }
              >
                {row.completed ? (
                  <>
                    <Undo2 size={17} />
                    {en ? "Uncheck" : "Vinkje weg"}
                  </>
                ) : (
                  <>
                    <Check size={20} />
                    {en ? "Log set" : "Set afvinken"}
                  </>
                )}
              </button>
            </div>
            {!timed(row) && (
              <p
                id={"rir-help-" + gi + "-" + si}
                className="rir-help mt-2 text-xs leading-relaxed text-muted"
              >
                {en
                  ? "How many more reps could you have done? Enter your own estimate or leave blank."
                  : "Hoeveel herhalingen had je nog gekund? Vul je eigen inschatting in of laat leeg."}
                {estimate != null && (
                  <strong>
                    {" "}
                    · {en ? "Calculated estimate" : "Berekende schatting"} {estimate}
                  </strong>
                )}
              </p>
            )}
            {!timed(row) && targetRir != null && row.setType === "normal" && (
              <p className="pt-1 text-xs text-muted">
                {en ? "Target" : "Doel"} · {targetRir} RIR
              </p>
            )}
          </div>
        );
      })}
      {last && special(last) && last.setType === "normal" && open < 0 && !editing && (
        <button
          type="button"
          onClick={() => {
            onRepeat(0);
            show(null, false);
          }}
          className="mt-2 flex min-h-12 w-full flex-wrap items-center justify-center gap-1 rounded-xl bg-primary px-2 py-2 text-sm font-bold text-primary-fg"
        >
          <Repeat2 size={15} />
          {en ? "Log again" : "Nog eens loggen"} · {summary(last)}
        </button>
      )}
      {repeat && !editing && (
        <div className="mt-2 grid grid-cols-[auto_1fr_auto] items-stretch gap-1">
          {[-1, 0, 1].map((delta) => {
            const reps = Number(last.reps) + delta;
            const text = summary({ ...last, reps: String(reps) });
            return (
              <button
                type="button"
                key={delta}
                disabled={reps < 1}
                aria-label={(en ? "Log again" : "Nog eens loggen") + " · " + text}
                className={
                  "flex min-h-12 min-w-0 flex-col items-center justify-center rounded-xl px-2 text-sm font-bold active:scale-[.98] disabled:opacity-30 " +
                  (delta === 0
                    ? "bg-primary text-primary-fg"
                    : "min-w-11 bg-primary/10 text-primary")
                }
                onClick={() => {
                  onRepeat(delta);
                  show(null, false);
                }}
              >
                {delta === 0 ? (
                  <>
                    <span className="inline-flex items-center gap-1 text-xs">
                      <Repeat2 size={14} />
                      {en ? "Log again" : "Nog eens loggen"}
                    </span>
                    <span className="break-all tabular-nums">{text}</span>
                  </>
                ) : (
                  <>
                    <span>{reps > 0 ? reps : "–"}</span>
                    <span className="text-xs">reps</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <button
          type="button"
          className="flex min-h-11 min-w-28 flex-1 items-center justify-center gap-1 rounded-xl bg-primary/10 text-sm font-semibold text-primary"
          onClick={() => {
            onAdd();
            show(rows.length);
          }}
        >
          <Plus size={17} />
          {en ? "Add set" : "Set toevoegen"}
        </button>
        {rows.every(isStandard) && (
          <button
            type="button"
            className="flex min-h-11 items-center gap-1 px-2 text-xs font-medium text-muted"
            onClick={() => {
              onWarmup();
              show(0);
            }}
          >
            <Flame size={16} className="text-warning" />
            {en ? "Warm-up" : "Opwarming"}
          </button>
        )}
        {rows.length > 1 && (
          <button
            type="button"
            aria-label={
              (en ? "Remove set " : "Verwijder set ") + (active < 0 ? rows.length : active + 1)
            }
            className="grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-danger/10 hover:text-danger"
            onClick={() => {
              onRemove(active < 0 ? rows.length - 1 : active);
              show(null, false);
            }}
          >
            <Trash2 size={17} />
          </button>
        )}
      </div>
    </div>
  );
}
