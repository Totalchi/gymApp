import { quality } from "./quality";
import { measureFields } from "./measurement";
import { fromKg } from "./units";
import { parseCookieHeader, stringFromBase64URL } from "@supabase/ssr";
import type { Job, Kit, Opening } from "./offlineTraining";

// Offline display selector only. No copy of login credentials is persisted.
// The API separately authenticates every upload, including retries after sign-out.
export function owner() {
  try {
    const key =
      "sb-" + new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split(".")[0] + "-auth-token";
    const parts = new Map(parseCookieHeader(document.cookie).map((c) => [c.name, c.value]));
    let raw = parts.get(key) ?? "";
    if (!raw) for (let i = 0; parts.has(key + "." + i); i++) raw += parts.get(key + "." + i);
    if (!raw) return "";
    const data = JSON.parse(raw.startsWith("base64-") ? stringFromBase64URL(raw.slice(7)) : raw);
    return typeof data.user?.id === "string" ? (data.user.id as string) : "";
  } catch {
    return "";
  }
}
export const changed = "gym-training-change";
export const notify = () => window.dispatchEvent(new Event(changed));
let connection: Promise<IDBDatabase> | undefined;
function open() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("gym-training", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("kits");
      req.result.createObjectStore("queue", { keyPath: "sessionId" });
    };
    req.onerror = () => {
      connection = undefined;
      reject(req.error);
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => {
        req.result.close();
        connection = undefined;
      };
      resolve(req.result);
    };
  }));
}
async function request<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = run(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
export async function kitForDevice(): Promise<Kit | undefined> {
  const id = owner();
  if (!id) return;
  const kit: Kit | undefined = await request("kits", "readonly", (s) => s.get(id));
  if (!kit || kit.owner !== owner()) return;
  for (const job of await queued()) {
    const last: Kit["previous"] = Object.create(null);
    for (const s of job.sets) {
      if (s.set_type !== "warmup")
        (last[s.exercise_id] ??= []).push({
          ...measureFields(s),
          kg: s.weight,
          weight: fromKg(s.weight, kit.unit),
          reps: s.reps,
        });
    }
    kit.previous = { ...kit.previous, ...last };
  }
  return kit.owner === owner() ? kit : undefined;
}
let preparing: Promise<Kit> | undefined;
export function prepare(force = false) {
  return (preparing ??= (async () => {
    const old = await kitForDevice();
    if (old && !force && Date.now() - old.updated < 15 * 60 * 1000) return old;
    const res = await fetch("/api/training/kit", {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw Error("Training download");
    const kit: Kit = await res.json();
    if (!kit?.owner || kit.owner !== owner() || !kit.exercises.length)
      throw Error("Account changed");
    await request("kits", "readwrite", (s) => s.put(kit, kit.owner));
    notify();
    return kit;
  })().finally(() => {
    preparing = undefined;
  }));
}
export function drafts() {
  const user = owner();
  const result: Opening[] = [];
  if (!user) return result;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith("gym-active-" + user + ":")) continue;
    try {
      const data = JSON.parse(localStorage.getItem(key) ?? "null");
      if (data?.owner === user) result.push(data);
    } catch {}
  }
  return result.sort((a, b) => b.performedAt.localeCompare(a.performedAt));
}
export function remember(item: Opening) {
  if (!item.owner || item.owner !== owner()) throw Error("Account changed");
  localStorage.setItem("gym-active-" + item.owner + ":" + item.sessionId, JSON.stringify(item));
}
export function forget(user: string, id: string) {
  localStorage.removeItem("gym-active-" + user + ":" + id);
  localStorage.removeItem("gymapp-rest-" + id);
  localStorage.removeItem("gym-pause:" + user + ":" + id);
  for (const key of ["draft", "start"]) localStorage.removeItem("gymapp-workout-" + key + "-" + id);
}
export type Queued = Job & { problem?: number };
export async function queued(): Promise<Queued[]> {
  const list: Queued[] = await request("queue", "readonly", (s) => s.getAll());
  return list
    .filter((j) => j.owner === owner())
    .sort((a, b) => a.finished.localeCompare(b.finished));
}
export async function enqueue(item: Job) {
  if (!item.owner || item.owner !== owner()) throw Error("Account changed");
  await request("queue", "readwrite", (s) => s.add(item));
  try {
    forget(item.owner, item.sessionId);
  } catch {}
  if (!navigator.onLine) void background();
  notify();
}
export async function background() {
  try {
    const registration = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    };
    await registration.sync?.register("gym-training");
  } catch {}
}
export async function upload(job: Job) {
  if (job.owner !== owner()) return 401;
  let ok = false;
  try {
    const r = await fetch("/api/training/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Gym-Sync": "1" },
      redirect: "error",
      body: JSON.stringify(job),
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) return r.status;
    ok = (await r.json()).receipt === job.receipt;
    return ok ? 200 : 502;
  } finally {
    void quality(ok ? "ok" : "failed").catch(() => {});
  }
}
let active: Promise<void> | undefined;
export function drain() {
  if (!navigator.onLine || !owner()) return Promise.resolve();
  return (active ??= (async () => {
    for (const job of await queued()) {
      if (job.owner !== owner() || job.problem === 409) continue;
      const status = await upload(job).catch(() => 503);
      // A receipt is immutable. A delayed response may not remove a replacement job.
      const db = await open();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("queue", "readwrite"),
          store = tx.objectStore("queue");
        const read = store.get(job.sessionId);
        read.onsuccess = () => {
          if (read.result?.receipt !== job.receipt) return;
          if (status === 200) store.delete(job.sessionId);
          else store.put({ ...job, problem: status });
        };
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      });
      notify();
      if (status === 200) window.dispatchEvent(new Event("gym-synced"));
      if (status === 401) break;
    }
  })().finally(() => {
    active = undefined;
  }));
}
export async function saveSeparate(job: Queued) {
  if (job.problem !== 409 || job.owner !== owner()) return;
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("queue", "readwrite"),
      store = tx.objectStore("queue");
    const read = store.get(job.sessionId);
    read.onsuccess = () => {
      if (read.result?.receipt !== job.receipt) return;
      store.add({
        ...job,
        local: true,
        sessionId: crypto.randomUUID(),
        receipt: crypto.randomUUID(),
        problem: undefined,
      });
      store.delete(job.sessionId);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  notify();
  await drain();
}

// Clear only the downloadable catalogue for this account. Never delete drafts or queued jobs.
export async function removeDownload(expected: string) {
  if (!expected || expected !== owner()) throw Error("Account changed");
  if (preparing) await preparing.catch(() => {});
  const db = await open();
  return new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction(["queue", "kits"], "readwrite");
    const jobs = tx.objectStore("queue").getAll();
    let removed = false;
    jobs.onsuccess = () => {
      if (
        owner() !== expected ||
        jobs.result.some((job: Queued) => job.owner === expected) ||
        drafts().length
      )
        return;
      tx.objectStore("kits").delete(expected);
      tx.objectStore("kits").delete([expected, "photos"]);
      removed = true;
    };
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      if (removed) notify();
      resolve(removed);
    };
  });
}

// Array keys are separate from string account keys, including on v1 devices.
export type LocalPhoto = { id: string; url: string; blob: Blob };
export async function readPhotos(id: string): Promise<LocalPhoto[]> {
  if (id !== owner()) return [];
  const photos = await request<LocalPhoto[] | undefined>("kits", "readonly", (s) =>
    s.get([id, "photos"]),
  );
  return owner() === id ? (photos ?? []) : [];
}
export async function storePhotos(id: string, photos: LocalPhoto[]) {
  if (!id || id !== owner()) throw Error("Account changed");
  // A failed download or quota error leaves the previous pack untouched.
  if (photos.length) await request("kits", "readwrite", (s) => s.put(photos, [id, "photos"]));
  else await request("kits", "readwrite", (s) => s.delete([id, "photos"]));
}
