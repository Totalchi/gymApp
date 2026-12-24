"use client";
import { Ellipsis } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** Klein ⋯-menu voor acties die je zelden nodig hebt. Sluit bij tikken ernaast. */
export function MoreMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const menu = ref.current;
      if (!menu?.open) return;
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        menu.querySelector("summary")?.focus();
      } else if (menu.contains(e.target as Node)) return;
      menu.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details ref={ref} className="more-menu relative shrink-0">
      <summary
        aria-label={label}
        className="grid size-11 cursor-pointer list-none place-items-center rounded-xl text-muted hover:bg-surface2 [&::-webkit-details-marker]:hidden"
      >
        <Ellipsis aria-hidden="true" size={20} />
      </summary>
      <div className="absolute right-0 z-20 mt-1 flex w-max min-w-44 max-w-[75vw] flex-col rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow-lg)]">
        {children}
      </div>
    </details>
  );
}
