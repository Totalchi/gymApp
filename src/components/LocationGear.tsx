"use client";
import { useEffect, useState } from "react";
import { equipment, initialGear, readGear, type Gear } from "@/lib/gear";
import { owner } from "@/lib/device";
import { useLang } from "./LangProvider";

const key = () => "gym-gear:" + owner();
const names = [
  "Halterstang",
  "Dumbbells",
  "Kabel",
  "Machine",
  "Lichaamsgewicht",
  "Kettlebells",
  "Elastieken",
  "Medicinebal",
  "Fitnessbal",
  "EZ-stang",
  "Foamroller",
  "Overige",
];
export function useGear(isolated = false) {
  const [gear, setGear] = useState(initialGear);
  useEffect(() => {
    if (isolated) return;
    try {
      setGear(readGear(localStorage.getItem(key())));
    } catch {}
  }, [isolated]);
  function save(data: Gear) {
    setGear(data);
    if (isolated) return;
    try {
      localStorage.setItem(key(), JSON.stringify(data));
    } catch {}
  }
  return { gear, save };
}
export function LocationGear({
  gear,
  save,
  compact = false,
}: {
  gear: Gear;
  save: (data: Gear) => void;
  compact?: boolean;
}) {
  const en = useLang() === "en";
  const current = gear[gear.place];
  return (
    <div className="text-sm">
      <div className="flex items-center gap-1">
        {(["gym", "home"] as const).map((place) => (
          <button
            type="button"
            className="min-h-11 rounded-xl px-2.5 font-semibold text-muted aria-pressed:bg-primary/15 aria-pressed:text-primary"
            key={place}
            aria-pressed={gear.place === place}
            onClick={() => save({ ...gear, place })}
          >
            {place === "gym" ? (en ? "Gym" : "Fitness") : en ? "Home" : "Thuis"}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted">
          {compact
            ? en
              ? "Plates per location"
              : "Schijven per locatie"
            : current.length
              ? current.length + " " + (en ? "selected" : "gekozen")
              : en
                ? "All gear"
                : "Al het materiaal"}
        </span>
      </div>
      {!compact && (
        <details>
          <summary className="cursor-pointer py-2 text-primary">
            {en ? "Available equipment" : "Beschikbaar materiaal"}
          </summary>
          <p className="pb-2 text-xs text-muted">
            {en
              ? "Choose what you have here. No selection shows everything. Saved on this device."
              : "Kies wat je hier hebt. Laat alles leeg om alles te zien. Opgeslagen op dit toestel."}
          </p>
          <div className="flex flex-wrap gap-1">
            {equipment.map((g, i) => (
              <button
                type="button"
                key={g}
                aria-pressed={current.includes(g)}
                className="min-h-11 rounded-xl bg-canvas px-3 text-xs capitalize aria-pressed:bg-primary aria-pressed:text-primary-fg"
                onClick={() =>
                  save({
                    ...gear,
                    [gear.place]: current.includes(g)
                      ? current.filter((x) => x !== g)
                      : [...current, g],
                  })
                }
              >
                {en ? g : names[i]}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="min-h-11 text-primary"
            onClick={() => save({ ...gear, [gear.place]: [] })}
          >
            {en ? "Clear selection" : "Selectie wissen"}
          </button>
        </details>
      )}
    </div>
  );
}
