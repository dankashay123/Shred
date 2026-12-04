// Rest time on the lock screen. iOS web apps can't run a live countdown there, and the app
// is paused once the phone locks, so instead: the moment you lock the phone (or switch
// apps) mid-rest, a silent notification shows when the rest ends. It's cleared when you
// come back. Needs the app installed to the Home Screen (iOS 16.4+) and permission.

const TAG = 'shred-rest';

export const noticeSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;

export const noticeAllowed = () => noticeSupported() && Notification.permission === 'granted';

/** Ask for permission. Must run from a tap. */
export async function askNotice(): Promise<NotificationPermission | 'unsupported'> {
  if (!noticeSupported()) return 'unsupported';
  try { return await Notification.requestPermission(); } catch { return 'denied'; }
}

export const endsAtText = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export async function showRestNotice(endsAt: number, body: string) {
  if (!noticeAllowed() || endsAt <= Date.now()) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(`Rest ends at ${endsAtText(endsAt)}`, {
      body, tag: TAG, silent: true, icon: `${import.meta.env.BASE_URL}icon-192.png`, badge: `${import.meta.env.BASE_URL}icon-192.png`,
      timestamp: endsAt,
    } as NotificationOptions);
  } catch { /* not available */ }
}

export async function clearRestNotice() {
  if (!noticeSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    (await reg?.getNotifications({ tag: TAG }))?.forEach((n) => n.close());
  } catch { /* ignore */ }
}
