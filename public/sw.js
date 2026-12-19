// Cache only public assets. A navigation must always check the current session.
const STATIC_CACHE = "gymapp-static-v2";
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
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
    <style>body{background:#0a101b;color:#f1f5fb;font:1rem/1.5 system-ui;display:grid;place-items:center;min-height:100dvh;margin:0}main{max-width:23rem;padding:1.75rem}strong{color:#81ccff}h1{line-height:1.1}p{color:#bcc8dc}a{display:inline-block;padding:.8rem 1.2rem;background:#81ccff;color:#0a101b;border-radius:.9rem;font-weight:650;text-decoration:none}</style>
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
  } else if (request.mode === "navigate" && !/^\/(api|auth)(\/|$)/.test(url.pathname)) {
    event.respondWith(fetch(request).catch(offline));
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
