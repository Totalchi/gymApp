// Cache only public assets. A navigation must always check the current session.
const STATIC_CACHE = "gymapp-static-v3";
self.addEventListener("install", (event) => {
  event.waitUntil(prepareShell("install").then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith("gymapp-pages-") ||
              (key.startsWith("gymapp-static-") && key !== STATIC_CACHE),
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

async function publicAsset(request) {
  const cached = await caches.match(request, { cacheName: STATIC_CACHE }).catch(() => undefined);
  if (cached) return cached;
  const response = await fetch(request);
  if (
    response.status === 200 &&
    !response.redirected &&
    !response.headers.get("Content-Type")?.includes("text/html") &&
    !/private|no-store/i.test(response.headers.get("Cache-Control") || "")
  ) {
    try {
      const cache = await caches.open(STATIC_CACHE);
      await cache.put(request, response.clone());
    } catch {
      /* Storage may be full or unavailable. */
    }
  }
  return response;
}

function offline() {
  const en = self.navigator.language?.toLowerCase().startsWith("en");
  const title = en ? "No connection" : "Geen verbinding";
  const detail = en
    ? "Reconnect to open this page. Your saved draft stays on this device."
    : "Maak opnieuw verbinding om deze pagina te openen. Je opgeslagen concept blijft op dit toestel.";
  return new Response(
    `<!doctype html><html lang="${en ? "en" : "nl"}"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>GymApp · ${title}</title>
    <style>body{background:#090b10;color:#f1f5fb;font:1rem/1.5 system-ui;display:grid;place-items:center;min-height:100dvh;margin:0}main{max-width:23rem;padding:1.75rem}strong{color:#5e9eff}h1{line-height:1.1}p{color:#bcc8dc}a{display:inline-block;padding:.8rem 1.2rem;background:#5e9eff;color:#061022;border-radius:.9rem;font-weight:650;text-decoration:none}</style>
    <main><strong>GymApp</strong><h1>${title}</h1><p>${detail}</p>
    <a href="">${en ? "Try again" : "Opnieuw proberen"}</a></main></html>`,
    {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      },
    },
  );
}

// Only for the screens you need in the gym, and never when the user chose to wait.
const PATIENCE = 6000;
async function navigate(request, url) {
  const session = url.pathname.match(/^\/workout\/([a-z0-9-]+)$/i)?.[1];
  const network = fetch(request);
  const shell = () => caches.match("/offline", { cacheName: STATIC_CACHE, ignoreVary: true });
  const local = (slow) => {
    const query = new URLSearchParams();
    if (session) query.set("resume", session);
    if (slow) query.set("slow", "1");
    return Response.redirect(url.origin + "/offline" + (query.size ? "?" + query : ""), 302);
  };
  try {
    if ((!session && url.pathname !== "/dashboard") || url.searchParams.has("wait"))
      return await network;
    let timer;
    const late = new Promise((resolve) => (timer = setTimeout(resolve, PATIENCE)));
    const response = await Promise.race([network, late]);
    clearTimeout(timer);
    if (response) return response;
    if (!(await shell()) || !(await downloaded())) return await network;
    network.catch(() => {});
    return local(true);
  } catch {
    return (await shell()) ? local(false) : offline();
  }
}

// Without a downloaded plan the offline page has nothing to offer; keep waiting instead.
// Never create the database here: its tables belong to the app.
function downloaded() {
  return new Promise((resolve) => {
    const req = indexedDB.open("gym-training");
    req.onupgradeneeded = () => req.transaction.abort();
    req.onerror = () => resolve(false);
    req.onblocked = () => resolve(false);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const count = db.transaction("kits", "readonly").objectStore("kits").count();
        count.onsuccess = () => {
          db.close();
          resolve(count.result > 0);
        };
        count.onerror = () => {
          db.close();
          resolve(false);
        };
      } catch {
        db.close();
        resolve(false);
      }
    };
  });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith("/_next/static/") ||
    /^\/icon-(180|192|512)\.png$/.test(url.pathname) ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(publicAsset(request));
  } else if (request.mode === "navigate" && url.pathname === "/test") {
    event.respondWith(
      fetch(request).catch(
        async () =>
          (await caches.match("/test", { cacheName: STATIC_CACHE, ignoreVary: true })) || offline(),
      ),
    );
  } else if (request.mode === "navigate" && url.pathname === "/offline") {
    event.respondWith(
      caches
        .match("/offline", { cacheName: STATIC_CACHE, ignoreVary: true })
        .then((hit) => hit || fetch(request))
        .catch(offline),
    );
  } else if (
    request.mode === "navigate" &&
    !/^\/(api|auth|login|forgot|register|reset)(\/|$)/.test(url.pathname)
  ) {
    event.respondWith(navigate(request, url));
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "GymApp";
  const options = {
    body: data.body || "",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: { url: data.url || "/notifications" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/notifications";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    }),
  );
});

// Only the anonymous, static training shell may be used for offline navigation.
// Commit its HTML last, so an interrupted update leaves the last working build.
const preparing = {};
function prepareShell(version, path = "/offline") {
  return (preparing[path] ??= (async () => {
    const cache = await caches.open(STATIC_CACHE);
    const previous = await cache.match(path, { ignoreVary: true });
    if (previous?.headers.get("X-Gym-Build") === version) return;
    const response = await fetch(path, {
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html"))
      throw Error("Offline shell");
    const html = await response.text();
    if (!html.includes(path === "/test" ? 'id="gym-trial-shell"' : 'id="training-shell"'))
      throw Error("Unexpected training page");
    const urls = [
      ...new Set(
        Array.from(html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g), (m) =>
          m[1].replaceAll("&amp;", "&"),
        ),
      ),
    ];
    if (!urls.some((url) => url.includes(".js"))) throw Error("No resources");
    await Promise.all(
      urls.map(async (path) => {
        if (await cache.match(path, { ignoreVary: true })) return;
        const asset = await fetch(path, { credentials: "omit", redirect: "error" });
        if (!asset.ok || asset.headers.get("content-type")?.includes("text/html"))
          throw Error("Training asset");
        await cache.put(path, asset);
      }),
    );
    await cache.put(
      path,
      new Response(html, {
        headers: { "Content-Type": "text/html; charset=utf-8", "X-Gym-Build": version },
      }),
    );
  })().finally(() => {
    preparing[path] = null;
  }));
}
self.addEventListener("message", (event) => {
  if (event.data?.type === "prepare-test") {
    event.waitUntil(
      prepareShell("test-" + Date.now(), "/test").then(
        () => event.ports[0]?.postMessage(true),
        async () =>
          event.ports[0]?.postMessage(
            !!(await caches.match("/test", { cacheName: STATIC_CACHE, ignoreVary: true })),
          ),
      ),
    );
  }
  if (event.data?.type === "prepare-training") {
    event.waitUntil(
      prepareShell(event.data.version).then(
        () => event.ports[0]?.postMessage(true),
        () => event.ports[0]?.postMessage(false),
      ),
    );
  }
});
self.addEventListener("sync", (event) => {
  if (event.tag === "gym-training") event.waitUntil(sendPending());
});
async function sendPending() {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("gym-training", 1);
    req.onupgradeneeded = () => req.transaction.abort();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    const jobs = await new Promise((resolve, reject) => {
      const req = db.transaction("queue").objectStore("queue").getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const session = await fetch("/api/training/sync", { cache: "no-store", redirect: "error" });
    if (!session.ok) throw Error("Account unavailable");
    const { owner } = await session.json();
    if (!owner) return;
    let incomplete = false;
    for (const job of jobs.sort((a, b) => a.finished.localeCompare(b.finished))) {
      if (job.owner !== owner || job.problem === 409) continue;
      // The endpoint requires the signed-in user and checks ownership on every request.
      let accepted = false;
      try {
        const res = await fetch("/api/training/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Gym-Sync": "1" },
          redirect: "error",
          body: JSON.stringify(job),
        });
        if (!res.ok) {
          if (res.status >= 500) incomplete = true;
          continue;
        }
        if ((await res.json()).receipt !== job.receipt) throw Error("Unconfirmed training");
        accepted = true;
      } finally {
        await countBackgroundAttempt(accepted).catch(() => {});
      }
      await new Promise((resolve, reject) => {
        const tx = db.transaction("queue", "readwrite"),
          store = tx.objectStore("queue");
        const req = store.get(job.sessionId);
        req.onsuccess = () => {
          if (req.result?.receipt === job.receipt) store.delete(job.sessionId);
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
      for (const client of await self.clients.matchAll({ type: "window" }))
        client.postMessage({ type: "training-synced" });
    }
    if (incomplete) throw Error("Retry training");
  } finally {
    db.close();
  }
}

// Same aggregate as foreground upload attempts. Never include a session identifier.
async function countBackgroundAttempt(ok) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("gym-quality", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("counts");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("counts", "readwrite");
      const store = tx.objectStore("counts");
      const read = store.get(1);
      read.onsuccess = () => {
        if (!read.result) return;
        const t = read.result;
        t.attempts++;
        if (!ok) t.failures++;
        store.put(t, 1);
      };
      tx.oncomplete = tx.onabort = () => {
        db.close();
        resolve();
      };
    };
  });
}
