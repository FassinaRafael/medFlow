/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { parsePushPayload, PUSH_NAVIGATE_MESSAGE, type PushNavigateMessage } from "./lib/pushPayload";

declare let self: ServiceWorkerGlobalScope;

// --- Offline shell (same behavior as the former generateSW config) ---
self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html")));

// --- Push ---
self.addEventListener("push", (event) => {
  // Always show something: iOS drops subscriptions of silent pushes.
  const content = parsePushPayload(event.data?.text() ?? null);
  event.waitUntil(
    self.registration.showNotification(content.title, {
      body: content.body,
      tag: content.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      data: { url: content.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data as { url?: unknown } | null)?.url;
  const url = typeof rawUrl === "string" ? rawUrl : "/";

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = windows[0];
      if (existing) {
        const message: PushNavigateMessage = { type: PUSH_NAVIGATE_MESSAGE, url };
        existing.postMessage(message);
        await existing.focus();
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
