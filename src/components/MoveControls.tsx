"use client";
import { useState, useEffect, useRef } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { ArrowUp, ArrowDown } from "lucide-react";
import { useLang } from "./LangProvider";
import { arrangeRoutine } from "@/app/routines/actions";

export function useOrder<T extends { id: string }>(
  original: T[],
  routineId: string,
  dayId: string | null,
) {
  const [rows, setRows] = useState(original);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const en = useLang() === "en";
  useEffect(() => {
    if (!lock.current) setRows(original);
  }, [original]);
  async function move(from: number, to: number) {
    if (
      lock.current ||
      from < 0 ||
      to < 0 ||
      to >= rows.length ||
      from >= rows.length ||
      from === to
    )
      return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    const next = arrayMove(rows, from, to);
    setRows(next);
    try {
      const ok = await arrangeRoutine(
        routineId,
        dayId,
        next.map((d) => d.id),
        rows.map((d) => d.id),
      );
      if (!ok) throw Error();
      setMessage((en ? "Saved at position " : "Opgeslagen op plaats ") + (to + 1));
    } catch {
      setRows(rows);
      setMessage(
        en
          ? "Move not confirmed. Original order restored. Refresh before retrying."
          : "Verplaatsen niet bevestigd. Volgorde hersteld. Vernieuw voor je het opnieuw probeert.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return {
    rows,
    move,
    controls: (index: number) => ({ index, count: rows.length, busy, move }),
    feedback: (
      <p role="status" className="px-4 text-sm text-muted empty:hidden" aria-live="polite">
        {message}
      </p>
    ),
  };
}
export type MoveProps = {
  index: number;
  count: number;
  busy: boolean;
  move: (from: number, to: number) => void;
};
export function MoveControls({ options, name }: { options: MoveProps; name: string }) {
  const en = useLang() === "en";
  const { count, index, busy, move } = options;
  if (count < 2) return null;
  return (
    <div
      className="flex items-center gap-1"
      role="group"
      aria-label={name + " · " + (index + 1) + "/" + count}
    >
      {[-1, 1].map((offset) => {
        const label = offset === 1 ? (en ? "Down" : "Omlaag") : en ? "Up" : "Omhoog";
        const Icon = offset === 1 ? ArrowDown : ArrowUp;
        const disabled = busy || index + offset < 0 || index + offset >= count;
        return (
          <button
            type="button"
            key={offset}
            aria-label={name + " · " + label}
            aria-disabled={disabled}
            onClick={() => {
              if (!disabled) move(index, index + offset);
            }}
            className="flex min-h-11 items-center gap-1 rounded-xl bg-canvas px-2.5 text-xs font-medium text-primary aria-disabled:opacity-40"
          >
            <Icon size={15} />
            {label}
          </button>
        );
      })}
      <span className="mx-1 text-xs tabular-nums text-muted">
        {index + 1}/{count}
      </span>
    </div>
  );
}
