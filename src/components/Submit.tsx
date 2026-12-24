"use client";
import { useFormStatus } from "react-dom";

export function Submit({ children, className }: { children: React.ReactNode; className: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? (
        <span className="inline-block size-4 rounded-full border-2 border-current border-r-transparent animate-spin" />
      ) : (
        children
      )}
    </button>
  );
}
