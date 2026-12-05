import { notificationPermission } from "../push/client";
import { alertBody } from "./alerts";
import type { Received } from "./model";

export async function notifyAnnouncement(item: Received): Promise<void> {
  if (notificationPermission() !== "granted") return;
  const title = item.title || "Announcement";
  const options = {
    body: alertBody(item.text),
    icon: "/icons/Icon-192.png",
    tag: `announce-${item.batch}`,
    data: { url: "/" },
  };
  const registration =
    "serviceWorker" in navigator
      ? await navigator.serviceWorker.getRegistration()
      : undefined;
  if (registration) {
    await registration.showNotification(title, options);
    return;
  }
  try {
    new Notification(title, options);
  } catch {
  }
}
