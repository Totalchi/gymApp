"use client";
import { useState } from "react";
import { updateProfile } from "@/app/settings/actions";
import { useLang } from "./LangProvider";

export function SaveProfile({
  children,
  confirmed,
}: {
  children: React.ReactNode;
  confirmed: boolean;
}) {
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
        if (data.get("weight_unit") === "lb") {
          if (
            !confirmed &&
            !confirm(
              en
                ? "Were your earlier exercises and routines without a unit all in kg? Confirm only if yes, or if you have no earlier weights. Otherwise cancel to keep your history unchanged."
                : "Stonden alle vroegere oefeningen en schema’s zonder eenheid in kg? Bevestig alleen als dit klopt of als je nog geen gewichten had. Annuleer bij gemengde eenheden.",
            )
          ) {
            setMsg("unit");
            return;
          }
          data.set("confirm_kg", "yes");
        }
        setBusy(true);
        try {
          const result = await updateProfile(data);
          setMsg(result);
          if (result === "ok") {
            void import("@/lib/device").then((m) => m.prepare(true)).catch(() => setMsg("offline"));
          }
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
                unit: en
                  ? "Unit change cancelled. Nothing saved."
                  : "Wijziging geannuleerd. Er is niets opgeslagen.",
                offline: en
                  ? "Profile saved. Refresh your offline data when connected."
                  : "Profiel opgeslagen. Vernieuw je offline gegevens zodra je verbinding hebt.",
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
