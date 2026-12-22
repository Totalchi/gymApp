"use client";
import { useEffect, useState } from "react";
export function ClipPreview({
  file,
  en,
  onReady,
}: {
  file: File;
  en: boolean;
  onReady?: (ready: boolean) => void;
}) {
  const [url, set] = useState(""),
    [bad, error] = useState(false);
  useEffect(() => {
    const src = URL.createObjectURL(file);
    set(src);
    error(false);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">
        {en
          ? "Private preview. Nothing has been sent."
          : "Privévoorbeeld. Er is nog niets verstuurd."}
      </p>
      {url && (
        <video
          key={url}
          className="max-h-64 w-full rounded-xl"
          playsInline
          controls
          preload="auto"
          aria-label={en ? "Video preview" : "Videovoorbeeld"}
          src={url}
          onLoadedData={(e) => {
            const ok = e.currentTarget.videoWidth > 0;
            error(!ok);
            onReady?.(ok);
          }}
          onError={() => {
            error(true);
            onReady?.(false);
          }}
        />
      )}
      {bad && (
        <p role="alert" className="text-warning">
          {en
            ? "This browser cannot play this clip. Try another video."
            : "Deze browser kan dit fragment niet afspelen. Kies een andere video."}
        </p>
      )}
    </div>
  );
}
