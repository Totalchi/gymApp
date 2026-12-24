"use client";
import { useEffect, useRef, useState } from "react";
import { Images, Download } from "lucide-react";
import { owner, readPhotos, storePhotos, type LocalPhoto } from "@/lib/device";
import type { Kit } from "@/lib/offlineTraining";

export function usePhotoKit(kit?: Kit) {
  const [pack, setPack] = useState<{ original: Kit; ready: Kit }>();
  useEffect(() => {
    if (!kit?.photos?.length) return;
    let active = true;
    const urls = new Map<string, string[]>();
    readPhotos(kit.owner)
      .then((photos) => {
        if (!active) return;
        const saved = new Map(photos.map((p) => [p.url, p.blob]));
        for (const photo of kit.photos ?? []) {
          const blob = saved.get(photo.url);
          if (!blob) continue;
          const images = urls.get(photo.id) ?? [];
          images.push(URL.createObjectURL(blob));
          urls.set(photo.id, images);
        }
        if (urls.size)
          setPack({
            original: kit,
            ready: {
              ...kit,
              exercises: kit.exercises.map((e) => ({ ...e, image_urls: urls.get(e.id) ?? [] })),
            },
          });
      })
      .catch(() => {
        /* Text guides work without photos. */
      });
    return () => {
      active = false;
      for (const list of urls.values()) for (const url of list) URL.revokeObjectURL(url);
    };
  }, [kit]);
  return pack && pack.original === kit ? pack.ready : kit;
}

export function PlanPhotos({ kit, en, online }: { kit: Kit; en: boolean; online: boolean }) {
  const [local, setLocal] = useState<LocalPhoto[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null);
  const account = kit.owner;
  useEffect(() => {
    let active = true;
    readPhotos(account)
      .then((rows) => {
        if (active) setLocal(rows);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
      controller.current?.abort();
    };
  }, [account]);
  const photos = Array.from(new Map((kit.photos ?? []).map((p) => [p.url, p])).values());
  const saved = new Map(local.map((p) => [p.url, p]));
  const missing = photos.filter((p) => !saved.has(p.url));
  const current = !missing.length && photos.length === local.length;
  const size = (n: number) =>
    n < 1000000
      ? Math.ceil(n / 1000) + " kB"
      : (n / 1000000).toLocaleString(en ? "en" : "nl", { maximumFractionDigits: 1 }) + " MB";
  async function change(remove = false) {
    if (controller.current) return;
    const job = new AbortController();
    controller.current = job;
    setFailed(false);
    setDone(0);
    try {
      const next: LocalPhoto[] = [];
      if (!remove)
        for (const photo of photos) {
          if (job.signal.aborted || account !== owner()) throw Error();
          const prior = saved.get(photo.url);
          if (prior) next.push(prior);
          else {
            if (
              !photo.url.startsWith(
                "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/",
              )
            )
              throw Error();
            const res = await fetch(photo.url, {
              signal: AbortSignal.any([job.signal, AbortSignal.timeout(20000)]),
              cache: "no-store",
              credentials: "omit",
              referrerPolicy: "no-referrer",
              redirect: "error",
            });
            if (!res.ok) throw Error();
            const blob = await res.blob();
            if (blob.type !== "image/jpeg" || !blob.size || blob.size > 2000000) throw Error();
            const img = new Image();
            img.src = URL.createObjectURL(blob);
            try {
              await img.decode();
            } finally {
              URL.revokeObjectURL(img.src);
            }
            next.push({ ...photo, blob });
          }
          setDone(next.length);
        }
      if (job.signal.aborted) throw Error();
      await storePhotos(account, next);
      setLocal(next);
    } catch {
      if (!job.signal.aborted) setFailed(true);
    } finally {
      controller.current = null;
      setDone(null);
    }
  }
  if (!ready || (!photos.length && !local.length && !failed)) return null;
  return (
    <section className="card-flat mb-4 p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <Images className="text-primary" size={18} />
        {en ? "Exercise photos" : "Oefenfoto’s"}
      </h2>
      <p className="text-sm text-muted mt-1" role="status">
        {local.length > 0 && (
          <>
            {local.length} {en ? "saved on this device" : "op dit toestel"} ·{" "}
            {size(local.reduce((n, p) => n + p.blob.size, 0))}
          </>
        )}
        {missing.length > 0 && (
          <span className="block">
            {missing.length} {en ? "photos to download" : "foto’s te downloaden"} · ≈{" "}
            {size(missing.reduce((n, p) => n + p.bytes, 0))}
          </span>
        )}
        {current && !!local.length && (
          <span className="block text-primary">
            {en ? "Photos ready offline" : "Foto’s offline beschikbaar"}
          </span>
        )}
      </p>
      {done !== null ? (
        <div className="mt-2">
          <progress
            className="w-full accent-primary"
            aria-label={en ? "Download progress" : "Downloadvoortgang"}
            value={done}
            max={photos.length || 1}
          />
          <div className="flex justify-between items-center">
            <span aria-live="polite">
              {done} / {photos.length}
            </span>
            {done < photos.length && (
              <button
                type="button"
                className="min-h-11"
                onClick={() => controller.current?.abort()}
              >
                {en ? "Cancel" : "Annuleren"}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {!current && photos.length > 0 && (
            <button
              type="button"
              className="min-h-11 flex items-center gap-2 text-sm text-primary font-semibold disabled:opacity-60"
              disabled={!online && !!missing.length}
              onClick={() => change()}
            >
              <Download size={17} className="shrink-0" />
              {!online && missing.length
                ? en
                  ? "Connect to download"
                  : "Verbind om te downloaden"
                : local.length
                  ? en
                    ? "Update photos"
                    : "Foto’s bijwerken"
                  : en
                    ? "Download routine photos"
                    : "Download foto’s van mijn schema"}
            </button>
          )}
          {local.length > 0 && (
            <button
              type="button"
              className="text-sm min-h-11 text-muted"
              onClick={() => change(true)}
            >
              {en ? "Delete photos only" : "Alleen foto’s wissen"}
            </button>
          )}
        </div>
      )}
      {failed && (
        <p role="alert" className="text-sm text-warning">
          {en
            ? "Photos unchanged. Check storage and connection."
            : "Foto’s ongewijzigd. Controleer je opslagruimte en verbinding."}
        </p>
      )}
    </section>
  );
}
