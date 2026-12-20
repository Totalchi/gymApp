"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { calcPlates, DEFAULT_PLATES, LB_PLATES } from "@/lib/plates";
import { useGear, LocationGear } from "./LocationGear";
import { owner } from "@/lib/device";
import { useUnit } from "./UnitProvider";
import { useT } from "./LangProvider";

const colors: Record<number, string> = {
  45: "#3379d3",
  35: "#dc8d2a",
  25: "#d74b62",
  20: "#3379d3",
  15: "#d59b24",
  10: "#198f70",
  5: "#798698",
  2.5: "#c56925",
  1.25: "#64748b",
};

export function PlateCalculator({
  onClose,
  initial,
  exercise,
  onApply,
}: {
  onClose: () => void;
  initial: number | null;
  exercise?: string;
  onApply?: (weight: number) => void;
}) {
  const unit = useUnit();
  const t = useT();
  const all = unit === "kg" ? DEFAULT_PLATES : LB_PLATES;
  const bars = unit === "kg" ? [20, 15, 10, 7, 0] : [45, 35, 25, 15, 0];
  const [weight, setWeight] = useState(String(initial ?? (unit === "kg" ? 60 : 135)));
  const [limits, setLimits] = useState<Record<number, number>>({});
  const [bar, setBar] = useState(bars[0]);
  const [plates, setPlates] = useState(all);
  const dialog = useRef<HTMLDialogElement>(null);
  const { gear, save } = useGear();
  const prefKey = "gymapp-plates-" + unit + ":" + gear.place;
  const [account, setAccount] = useState("");
  useEffect(() => setAccount(owner()), []);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    try {
      setBar(bars[0]);
      setLimits({});
      setPlates(all);
      const pref = JSON.parse(
        localStorage.getItem(prefKey + ":" + account) ??
          (gear.place === "gym" ? localStorage.getItem("gymapp-plates-" + unit) : null) ??
          "null",
      );
      if (pref && bars.includes(pref.bar) && Array.isArray(pref.plates)) {
        setBar(pref.bar);
        setLimits(pref.limits ?? {});
        const saved = all.filter((p) => pref.plates.includes(p));
        if (saved.length) setPlates(saved);
      }
    } catch {}
    return () => el.close();
    // Only the unit changes the list of bars and plates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefKey, account]);
  function configure(nextBar: number, nextPlates: number[], inventory = limits) {
    setBar(nextBar);
    setLimits(inventory);
    setPlates(nextPlates);
    try {
      localStorage.setItem(
        prefKey + ":" + account,
        JSON.stringify({ bar: nextBar, plates: nextPlates, limits: inventory }),
      );
    } catch {}
  }
  const total = Number(weight.replace(",", "."));
  const valid = !!weight && Number.isFinite(total) && total >= bar && total <= 10000;
  const result = calcPlates(total, bar, plates, limits);
  return (
    <dialog
      ref={dialog}
      onCancel={onClose}
      aria-labelledby="plate-title"
      className="card-flat m-auto max-h-[90dvh] w-[min(94%,430px)] overflow-y-auto p-5 text-fg backdrop:bg-black/70"
    >
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold" id="plate-title">
            {t("plate.title")}
          </h2>
          {exercise && <p className="text-sm text-muted">{exercise}</p>}
        </div>
        <button
          onClick={onClose}
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface2"
          aria-label={t("common.close")}
        >
          <X size={20} />
        </button>
      </div>
      <LocationGear gear={gear} save={save} compact />
      <div className="flex items-end gap-3">
        <label className="flex-1 text-sm text-muted">
          {t("plate.target")} ({unit})
          <input
            type="number"
            step="any"
            min={bar}
            max="10000"
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="input mt-1 text-lg font-bold"
          />
        </label>
        <label className="text-sm text-muted">
          {t("plate.bar")}
          <select
            value={bar}
            onChange={(e) => configure(Number(e.target.value), plates)}
            className="input mt-1 min-h-12"
          >
            {bars.map((b) => (
              <option key={b} value={b}>
                {b} {unit}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="my-4 rounded-xl bg-canvas p-4" aria-live="polite">
        {!valid ? (
          <p className="text-sm text-warning">
            {t("plate.range")} {bar} – 10 000 {unit}
          </p>
        ) : (
          <>
            <p className="mb-3 text-sm text-muted">{t("plate.perSide")}</p>
            {result.perSide.length ? (
              <>
                {result.perSide.reduce((n, item) => n + item.count, 0) <= 10 && (
                  <div aria-hidden className="flex h-24 items-center overflow-hidden">
                    <div className="h-3 w-9 shrink-0 rounded-l bg-slate-400" />
                    <div className="h-12 w-3 shrink-0 rounded-sm bg-slate-500" />
                    {result.perSide.flatMap(({ plate, count }) =>
                      Array.from({ length: count }, (_, i) => (
                        <div
                          key={plate + "-" + i}
                          className="mx-px w-6 rounded border-x border-white/30 shadow-inner"
                          style={{
                            height: 32 + Math.sqrt(plate / all[0]) * 60,
                            background: colors[plate],
                          }}
                        />
                      )),
                    )}
                    <div className="h-4 min-w-4 flex-1 rounded-r bg-slate-400" />
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-2 text-sm font-bold">
                  {result.perSide.map(({ plate, count }) => (
                    <span key={plate} className="flex items-center gap-1">
                      <i className="size-2 rounded-full" style={{ background: colors[plate] }} />
                      {count} × {plate} {unit}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <p>{t("plate.barOnly")}</p>
            )}
            <p className="mt-4 border-t border-line pt-3 font-semibold">
              {t("plate.total")} {result.achievable} {unit}
            </p>
            {result.leftover > 0 && <p className="mt-1 text-sm text-warning">{t("plate.lower")}</p>}
          </>
        )}
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">
          {t("plate.available")} ({unit})
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {all.map((p) => {
            const enabled = plates.includes(p);
            return (
              <button
                key={p}
                aria-pressed={enabled}
                disabled={enabled && plates.length === 1}
                onClick={() =>
                  configure(bar, enabled ? plates.filter((v) => v !== p) : [...plates, p])
                }
                className="min-h-11 min-w-11 rounded-xl border border-line px-2 text-sm font-semibold text-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
              >
                {p}
              </button>
            );
          })}
        </div>
      </fieldset>
      <details className="mt-4">
        <summary className="cursor-pointer py-2 text-sm font-medium text-primary">
          {t("plate.pairs")}
        </summary>
        <div className="grid grid-cols-2 gap-3">
          {plates.map((p) => (
            <label key={p} className="text-xs font-medium text-muted">
              {p} {unit}
              <select
                className="input mt-1 min-h-11"
                value={limits[p] ?? ""}
                onChange={(e) => {
                  const next = { ...limits };
                  if (e.target.value === "") delete next[p];
                  else next[p] = Number(e.target.value);
                  configure(bar, plates, next);
                }}
              >
                <option value="">∞</option>
                {Array.from({ length: 20 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </details>
      {onApply && (
        <button
          className="btn-primary mt-5 w-full"
          disabled={!valid}
          onClick={() => {
            onApply(result.achievable);
            onClose();
          }}
        >
          {t("plate.apply")} {valid ? result.achievable + " " + unit : ""}
        </button>
      )}
    </dialog>
  );
}
