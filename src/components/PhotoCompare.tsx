"use client";
import { useState } from "react";
import Image from "next/image";
import { useLang } from "./LangProvider";

export function PhotoCompare({ photos }: { photos: { id: string; taken_on: string }[] }) {
  const en = useLang() === "en";
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState([photos.at(-1)?.id, photos[0]?.id]);
  if (photos.length < 2) return null;
  return (
    <details className="card-flat mb-4 p-4" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer py-2 font-semibold text-primary">
        {en ? "Compare two photos" : "Vergelijk twee foto’s"}
      </summary>
      {open && (
        <>
          <p className="mb-3 text-xs text-muted">
            {en
              ? "Only you see this comparison. Sharing settings stay unchanged."
              : "Alleen jij ziet deze vergelijking. Je deelinstellingen blijven hetzelfde."}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {ids.map((id, i) => (
              <div className="min-w-0" key={i}>
                <select
                  value={id}
                  className="input mb-2 px-1 text-sm"
                  aria-label={(en ? "Photo " : "Foto ") + (i + 1)}
                  onChange={(e) => setIds(ids.map((v, j) => (i === j ? e.target.value : v)))}
                >
                  {photos.map((p, j) => (
                    <option key={p.id} disabled={p.id === ids[1 - i]} value={p.id}>
                      {new Date(p.taken_on).toLocaleDateString(en ? "en-GB" : "nl-BE", {
                        timeZone: "UTC",
                      })}{" "}
                      · {j + 1}
                    </option>
                  ))}
                </select>
                {id && (
                  <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-canvas">
                    <Image
                      unoptimized
                      src={"/api/progress-photo/" + id}
                      alt={(en ? "Photo " : "Foto ") + (i + 1)}
                      fill
                      className="object-contain"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </details>
  );
}
