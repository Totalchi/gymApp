"use client";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { drafts, owner, queued, removeDownload } from "@/lib/device";
import { signout } from "@/app/login/actions";
import { useLang, useT } from "./LangProvider";

export function SignOutButton({ account }: { account: string }) {
  const en = useLang() === "en",
    t = useT();
  const [waiting, setWaiting] = useState(false);
  const [warning, setWarning] = useState("");
  async function check() {
    setWaiting(true);
    try {
      const jobs = await queued();
      const open = drafts().filter((d) => !jobs.some((j) => j.sessionId === d.sessionId));
      if (!account || owner() !== account) throw Error();
      if (jobs.length || open.length) {
        setWarning(
          en
            ? jobs.length +
                " awaiting sync, " +
                open.length +
                " unfinished. Sign back in with this account on this device to continue."
            : jobs.length +
                " te synchroniseren, " +
                open.length +
                " onafgewerkt. Log op dit toestel opnieuw in met hetzelfde account om verder te gaan.",
        );
        setWaiting(false);
        return;
      }
    } catch {
      setWarning(
        en
          ? "Could not check local data. Check your offline workouts before signing out."
          : "Lokale gegevens niet bereikbaar. Controleer je offline trainingen voor je uitlogt.",
      );
      setWaiting(false);
      return;
    }
    await signout();
  }
  if (warning)
    return (
      <div className="space-y-2 p-4 text-sm">
        <p role="alert" className="text-warning">
          {warning}
        </p>
        <a href="/offline" className="btn-primary w-full">
          {en ? "Review workouts" : "Trainingen bekijken"}
        </a>
        <div className="flex flex-wrap justify-between">
          <button className="min-h-11 font-semibold text-primary" onClick={() => setWarning("")}>
            {en ? "Cancel" : "Annuleren"}
          </button>
          <form action={signout}>
            <button className="min-h-11 text-danger">
              {en ? "Sign out anyway" : "Toch uitloggen"}
            </button>
          </form>
        </div>
      </div>
    );
  return (
    <button
      type="button"
      disabled={waiting}
      onClick={check}
      className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-danger transition hover:bg-surface2"
    >
      <LogOut size={20} />
      <span className="flex-1 font-medium">
        {t("nav.logout")}
        {waiting ? "…" : ""}
      </span>
    </button>
  );
}

export function OfflineControl({
  account,
  open,
  waiting,
  en,
}: {
  account: string;
  open: number;
  waiting: number;
  en: boolean;
}) {
  const [storage, setStorage] = useState<StorageEstimate>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void navigator.storage
      ?.estimate?.()
      .then(setStorage)
      .catch(() => {});
  }, []);
  const bytes = (value: number) =>
    new Intl.NumberFormat(en ? "en-GB" : "nl-BE", { maximumFractionDigits: 1 }).format(
      value / 1048576,
    ) + " MB";
  async function clear() {
    if (
      !confirm(
        en
          ? "Remove the downloaded exercises, routines and recent sets from this device? The next online visit will download them again."
          : "Gedownloade oefeningen, schema’s en recente sets op dit toestel wissen? Bij het volgende online bezoek downloadt de app ze opnieuw.",
      )
    )
      return;
    setBusy(true);
    try {
      if (!(await removeDownload(account))) throw Error();
    } catch {
      setMessage(
        en
          ? "Download not removed. Check this account and your unfinished sessions."
          : "Download niet gewist. Controleer je account en open trainingen.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mb-4 rounded-2xl border border-line px-3 text-sm">
      <summary className="cursor-pointer py-3 font-semibold">
        {en ? "Account & device storage" : "Account en toestelopslag"}
      </summary>
      <div className="space-y-2 pb-3">
        <p>
          {en ? "Account ending in" : "Account eindigt op"} <b>…{account.slice(-6)}</b>
        </p>
        <p>
          {en ? "Unfinished" : "Onafgewerkt"} · {open} <br />
          {en ? "Waiting for sync" : "Te synchroniseren"} · {waiting}
        </p>
        {storage?.usage != null && storage.quota != null ? (
          <p>
            {en
              ? "Estimated browser usage for this site"
              : "Geschatte browseropslag voor deze site"}{" "}
            · {bytes(storage.usage)} / {bytes(storage.quota)}
          </p>
        ) : (
          <p>
            {en
              ? "Storage estimate unavailable."
              : "Geen schatting van de browseropslag beschikbaar."}
          </p>
        )}
        <p className="text-xs leading-relaxed text-muted">
          {open || waiting
            ? en
              ? "Finish and sync workouts before removing the download."
              : "Rond eerst alle trainingen af en synchroniseer ze."
            : en
              ? "Removes the downloaded exercises, plans and recent sets for this account only. The next online visit downloads them again. Preferences stay on this device."
              : "Wist de gedownloade oefeningen, schema’s en recente sets van dit account. Bij je volgende online bezoek downloadt de app ze opnieuw. Voorkeuren blijven bewaard."}
        </p>
        <button
          disabled={busy || !!waiting || !!open}
          type="button"
          className="min-h-11 text-danger disabled:opacity-50"
          onClick={clear}
        >
          {en ? "Remove local download" : "Lokale download wissen"}
        </button>
        {message && <p role="alert">{message}</p>}
      </div>
    </details>
  );
}
