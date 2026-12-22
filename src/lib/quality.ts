export type Totals = { opens: number; milliseconds: number; attempts: number; failures: number };
export function sample(t: Totals, value: "ok" | "failed" | number): Totals {
  if (typeof value === "number")
    return Number.isFinite(value) && value >= 0
      ? { ...t, opens: t.opens + 1, milliseconds: t.milliseconds + Math.round(value) }
      : t;
  return { ...t, attempts: t.attempts + 1, failures: t.failures + Number(value === "failed") };
}
export function quality(cmd: "read" | "on" | "off" | "ok" | "failed" | number) {
  return new Promise<Totals | null>((resolve, reject) => {
    const req = indexedDB.open("gym-quality", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("counts");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("counts", "readwrite"),
        s = tx.objectStore("counts");
      const get = s.get(1);
      let next: Totals | null = null;
      get.onsuccess = () => {
        next = get.result ?? null;
        if (cmd === "off") {
          s.clear();
          next = null;
        } else if (cmd === "on") {
          next = { opens: 0, milliseconds: 0, attempts: 0, failures: 0 };
          s.put(next, 1);
        } else if (next && cmd !== "read") {
          next = sample(next, cmd);
          s.put(next, 1);
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve(next);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export function markOpen() {
  try {
    sessionStorage.setItem("gym-open-at", String(Date.now()));
  } catch {}
}
export function firstSet() {
  let start = performance.timeOrigin;
  try {
    const at = Number(sessionStorage.getItem("gym-open-at"));
    sessionStorage.removeItem("gym-open-at");
    if (at > 0 && Date.now() - at < 120000) start = at;
    else if (performance.now() > 120000) return;
  } catch {
    return;
  }
  void quality(Date.now() - start).catch(() => {});
}
