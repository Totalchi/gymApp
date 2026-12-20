"use client";
import { displayKg } from "@/lib/units";
import { useState } from "react";
import { validJob, type Job } from "@/lib/offlineTraining";
import { enqueue, drain, owner, drafts, queued } from "@/lib/device";
import { Download, Upload } from "lucide-react";

export function Backup({ job, en }: { job: Job; en: boolean }) {
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ format: "gymapp-1", job })], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download =
      "GymApp-" + job.performedAt.slice(0, 10) + "-" + job.sessionId.slice(0, 8) + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
  }
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer py-2 text-primary">
        {en ? "Review or back up" : "Bekijk sets of maak een back-up"}
      </summary>
      {job.sets.map((s, i) => (
        <div className="flex justify-between gap-2 py-1" key={i}>
          <span>{s.exercise_name}</span>
          <b>
            {s.weight != null
              ? displayKg(s.weight, s.input_unit ?? "kg") + " " + (s.input_unit ?? "kg") + " × "
              : ""}
            {s.reps}
          </b>
        </div>
      ))}
      {!!job.notes && <p className="my-2 whitespace-pre-wrap break-words">{job.notes}</p>}
      <p className="text-xs text-muted">
        {en
          ? "Your file includes your exercises and notes. Keep it private."
          : "Je bestand bevat je oefeningen en notities. Bewaar het privé."}
      </p>
      <button onClick={download} className="btn-ghost mt-2">
        <Download size={16} /> {en ? "Save backup" : "Back-up opslaan"}
      </button>
    </details>
  );
}

export function Restore({ en }: { en: boolean }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function restore(file: File) {
    setBusy(true);
    setMsg("");
    try {
      if (file.size > 5000000) throw Error();
      const data = JSON.parse(await file.text());
      const job: Job = data?.job;
      if (
        data?.format !== "gymapp-1" ||
        !validJob(job) ||
        !job.owner ||
        job.owner !== owner() ||
        ![job.sessionId, job.receipt].every((s) =>
          /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s),
        )
      )
        throw Error();
      if (
        drafts().some((d) => d.sessionId === job.sessionId) ||
        (await queued()).some((j) => j.sessionId === job.sessionId)
      ) {
        setMsg(
          en
            ? "This training is already on this device."
            : "Deze training staat al op dit toestel.",
        );
        return;
      }
      if (
        !confirm(
          job.dayName +
            " · " +
            job.sets.length +
            " sets · " +
            job.performedAt.slice(0, 10) +
            "\n" +
            (en
              ? "Restore this workout to your account?"
              : "Deze training terugzetten in je account?"),
        )
      )
        return;
      const safe: Job = {
        owner: job.owner,
        sessionId: job.sessionId,
        receipt: job.receipt,
        local: job.local,
        performedAt: job.performedAt,
        finished: job.finished,
        dayName: job.dayName,
        dayId: job.dayId,
        routineId: job.routineId,
        seconds: job.seconds,
        notes: job.notes,
        sets: job.sets,
      };
      await enqueue(safe);
      setMsg(en ? "Restored to the sync queue." : "Teruggezet in de wachtrij.");
      await drain().catch(() => {});
    } catch {
      setMsg(
        en
          ? "Could not restore. Check the file and account."
          : "Herstellen mislukt. Controleer het bestand en het account.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-4">
      <label className="btn-ghost relative w-full overflow-hidden">
        <Upload size={16} />
        {en ? "Restore a backup" : "Back-up terugzetten"}
        <input
          disabled={busy}
          type="file"
          className="absolute inset-0 w-full cursor-pointer opacity-0"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void restore(file);
            e.target.value = "";
          }}
        />
      </label>
      <p className="mt-2 text-sm text-muted" role="status">
        {msg}
      </p>
    </div>
  );
}
