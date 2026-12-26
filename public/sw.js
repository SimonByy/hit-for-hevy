// Only for notifications. Nothing is cached, so the app is always the newest version.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // Not ours to read. Phones still want something shown for every push.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "HIT for Hevy", {
      body: message.body || "Check out today's workout!",
      icon: "/icon-192",
      badge: "/badge-96",
      tag: message.url ? "workout" : "morning-reminder",
      data: { url: typeof message.url === "string" && /^\/(?![\/\\])/.test(message.url) ? message.url : "/today" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? "/today";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      const open = windows[0];
      if (!open) return self.clients.openWindow(url);
      await open.focus();
      return open.navigate ? open.navigate(url).catch(() => undefined) : undefined;
    }),
  );
});
