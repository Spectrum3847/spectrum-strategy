import { notificationPermission } from "../push/client";
import { alertBody } from "./alerts";
import type { Received } from "./model";

export interface Notice {
  title: string;
  body: string;
  tag: string;
  url: string;
}

export async function notify(notice: Notice): Promise<void> {
  if (notificationPermission() !== "granted") return;
  const options = {
    body: notice.body,
    icon: "/icons/Icon-192.png",
    tag: notice.tag,
    data: { url: notice.url },
  };
  const registration =
    "serviceWorker" in navigator
      ? await navigator.serviceWorker.getRegistration()
      : undefined;
  if (registration) {
    await registration.showNotification(notice.title, options);
    return;
  }
  try {
    new Notification(notice.title, options);
  } catch {
  }
}

export const notifyAnnouncement = (item: Received): Promise<void> =>
  notify({
    title: item.title || "Announcement",
    body: alertBody(item.text),
    tag: `announce-${item.batch}`,
    url: item.href !== "" ? item.href : "/",
  });
