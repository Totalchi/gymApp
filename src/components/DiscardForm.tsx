"use client";
import type { ReactNode } from "react";
import { forget, notify, owner } from "@/lib/device";

/** Ruimt ook de kopie op dit toestel op, anders blijft een weggegooide training opduiken. */
export function DiscardForm({
  action,
  ids,
  children,
}: {
  action: (form: FormData) => Promise<void>;
  ids: string[];
  children: ReactNode;
}) {
  return (
    <form
      action={action}
      className="mt-6"
      onSubmit={() => {
        const user = owner();
        if (!user || !navigator.onLine) return;
        try {
          ids.forEach((id) => forget(user, id));
          notify();
        } catch {}
      }}
    >
      {children}
    </form>
  );
}
