// Only for the morning reminder. Nothing is cached, so the app is always the newest version.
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
      badge: "/icon-192",
      tag: "morning-reminder",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      const open = windows[0];
      if (!open) return self.clients.openWindow("/today");
      await open.focus();
      return open.navigate ? open.navigate("/today").catch(() => undefined) : undefined;
    }),
  );
});
