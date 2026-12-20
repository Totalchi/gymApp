"use client";
import { useState } from "react";
import { updateProfile } from "@/app/settings/actions";
import { useLang } from "./LangProvider";

export function SaveProfile({ children, unit }: { children: React.ReactNode; unit: string }) {
  const en = useLang() === "en";
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-5 card-flat p-5"
      onChange={() => setMsg("")}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        if (
          data.get("weight_unit") !== unit &&
          !confirm(
            en
              ? "Changing the unit only changes labels. Past values will stay the same. Continue?"
              : "Je wijzigt alleen de eenheid op het scherm. Eerdere gewichten worden niet omgerekend. Doorgaan?",
          )
        )
          return;
        setBusy(true);
        try {
          setMsg(await updateProfile(data));
        } catch {
          setMsg("failed");
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        {children}
      </fieldset>
      {msg && (
        <p role="status" className={msg === "ok" ? "text-success" : "text-warning"}>
          {
            (
              {
                ok: en ? "Profile saved." : "Profiel opgeslagen.",
                taken: en
                  ? "Username already in use. Choose another. Nothing was saved."
                  : "Deze gebruikersnaam is al bezet. Kies een andere. Er is niets opgeslagen.",
                invalid: en
                  ? "Use letters, numbers, dots, underscores or hyphens."
                  : "Gebruik letters, cijfers, punten, liggende streepjes of koppeltekens.",
                failed: en
                  ? "Could not save your profile. Retry."
                  : "Opslaan mislukt. Probeer opnieuw.",
              } as Record<string, string>
            )[msg]
          }
        </p>
      )}
    </form>
  );
}
