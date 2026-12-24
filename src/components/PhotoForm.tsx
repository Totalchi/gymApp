"use client";
import { useState } from "react";

import { useLang, useT } from "./LangProvider";
import { PhotoCompare } from "./PhotoCompare";
import Image from "next/image";
import { ConfirmButton } from "./ConfirmButton";
import {
  deleteProgressPhoto,
  togglePhotoShared,
  uploadProgressPhoto,
} from "@/app/body/photoActions";

// Re-encode pixels only. The original, filename and camera metadata stay on the device.
async function preparePhoto(file: File) {
  if (file.size > 8 * 1024 * 1024 || !/^image\/(jpeg|png|webp|heic|heif|avif)$/.test(file.type))
    throw Error();
  const image = new window.Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const q of [0.89, 0.72]) {
      const result = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", q),
      );
      if (result && result.type === "image/jpeg" && result.size > 0 && result.size < 4000000)
        return result;
    }
    throw Error();
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Photo = { id: string; taken_on: string; shared_with_coach: boolean };
export function PhotoForm({ today, initial }: { today: string; initial: Photo[] }) {
  const [photos, setPhotos] = useState(initial);
  const [previous, setPrevious] = useState(initial);
  if (previous !== initial) {
    setPrevious(initial);
    setPhotos(initial);
  }
  const loc = useLang() === "en" ? "en-US" : "nl-NL";
  const t = useT(),
    en = useLang() === "en";
  const [sending, setSending] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [status, setStatus] = useState<
    "idle" | "busy" | "failed" | "ready" | "saved" | "unconfirmed"
  >("idle");
  return (
    <>
      <form
        className="mb-4 card-flat p-5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!photo || sending) return;
          const form = event.currentTarget;
          const data = new FormData(form);
          data.set("photo", photo, "progress.jpg");
          setSending(true);
          try {
            const saved = await uploadProgressPhoto(data);
            if (!saved) {
              setStatus("unconfirmed");
              return;
            }
            setPhotos((list) =>
              [saved, ...list.filter((p) => p.id !== saved.id)].sort((a, b) =>
                b.taken_on.localeCompare(a.taken_on),
              ),
            );
            form.reset();
            setPhoto(null);
            setStatus("saved");
          } catch {
            setStatus("unconfirmed");
          } finally {
            setSending(false);
          }
        }}
      >
        <fieldset className="min-w-0" disabled={sending}>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block min-w-0 max-w-full">
              <span className="mb-1 block text-xs text-muted">{t("body.date")}</span>
              <input
                type="date"
                name="taken_on"
                defaultValue={today}
                className="min-w-0 max-w-full rounded-lg border border-line bg-canvas px-2.5 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </label>
            <label className="block min-w-0 max-w-full">
              <span className="mb-1 block text-xs text-muted">{t("photos.photo")} · max. 8 MB</span>
              <input
                type="file"
                disabled={status === "busy"}
                onChange={async (event) => {
                  const input = event.currentTarget;
                  const file = input.files?.[0];
                  setPhoto(null);
                  if (!file) return setStatus("idle");
                  setStatus("busy");
                  try {
                    const blob = await preparePhoto(file);
                    setPhoto(blob);
                    setStatus("ready");
                  } catch {
                    input.value = "";
                    setStatus("failed");
                  }
                }}
                accept="image/jpeg,image/png,image/webp,image/heif,image/heic,image/avif"
                required
                className="block w-full min-w-0 max-w-full text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-fg"
              />
            </label>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" name="shared_with_coach" className="h-4 w-4 accent-primary" />
            {t("photos.shareCoach")}
          </label>
          <p role="status" className="mt-2 text-sm text-muted">
            {status === "idle" &&
              (en
                ? "A JPEG copy is prepared on this device."
                : "Je toestel maakt een aparte jpg-kopie.")}
            {status === "busy" && (en ? "Preparing…" : "Foto voorbereiden…")}
            {status === "saved" && (en ? "Photo saved." : "Foto opgeslagen.")}
            {status === "unconfirmed" &&
              (en
                ? "Upload not confirmed. Check your photos before retrying."
                : "Upload niet bevestigd. Controleer je foto's voor je opnieuw probeert.")}
            {status === "ready" && (en ? "Copy ready to upload." : "Kopie klaar om te uploaden.")}
            {status === "failed" &&
              (en
                ? "Cannot open this file. Try a JPEG up to 8 MB."
                : "Kan dit bestand niet openen. Probeer een jpg van maximaal 8 MB.")}
          </p>
          <button
            type="submit"
            disabled={!photo || sending}
            className="mt-3 block btn-primary disabled:opacity-60"
          >
            {t("photos.upload")}
            {sending ? "…" : ""}
          </button>
        </fieldset>
      </form>{" "}
      <PhotoCompare
        key={photos
          .map((p) => p.id)
          .sort()
          .join()}
        photos={photos.map(({ id, taken_on }) => ({ id, taken_on }))}
      />
      {photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line py-10 text-center text-sm text-faint">
          {t("photos.empty")}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((p) => (
            <div key={p.id} className="overflow-hidden card-flat">
              <div className="relative aspect-square bg-canvas">
                <Image
                  unoptimized
                  src={"/api/progress-photo/" + p.id}
                  alt=""
                  fill
                  sizes="33vw"
                  className="object-cover"
                />
              </div>
              <div className="p-2.5">
                <p className="text-xs font-medium">
                  {new Date(p.taken_on).toLocaleDateString(loc, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <form action={togglePhotoShared}>
                    <input type="hidden" name="id" value={p.id} />
                    <input
                      type="hidden"
                      name="shared"
                      value={p.shared_with_coach ? "false" : "true"}
                    />
                    <button
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        p.shared_with_coach
                          ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                          : "bg-surface2 text-faint ring-1 ring-line"
                      }`}
                    >
                      {p.shared_with_coach ? `✓ ${t("photos.shared")}` : t("photos.private")}
                    </button>
                  </form>
                  <form action={deleteProgressPhoto}>
                    <input type="hidden" name="id" value={p.id} />

                    <ConfirmButton
                      message={t("confirm.photo")}
                      confirmLabel={t("common.delete")}
                      cancelLabel={t("common.cancel")}
                      className="text-xs text-faint transition hover:text-danger"
                    >
                      {t("common.delete")}
                    </ConfirmButton>
                  </form>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
