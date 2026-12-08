// Rest time on the lock screen. iOS web apps can't run a live countdown there, and the app
// is paused once the phone locks, so instead: the moment you lock the phone (or switch
// apps) mid-rest, a silent notification shows when the rest ends. It's cleared when you
// come back. Needs the app installed to the Home Screen (iOS 16.4+) and permission.

const TAG = 'shred-rest';

// Keep the service worker registration in hand: once the phone locks, iOS freezes the page
// within moments, so there's no time to wait for it then.
let reg: ServiceWorkerRegistration | null = null;
const grab = () => { navigator.serviceWorker?.getRegistration().then((r) => { reg = r ?? reg; }).catch(() => {}); };
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) { grab(); navigator.serviceWorker.ready.then((r) => { reg = r; }).catch(() => {}); }

export const noticeSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;

export const noticeAllowed = () => noticeSupported() && Notification.permission === 'granted';

/** Ask for permission. Must run from a tap. */
export async function askNotice(): Promise<NotificationPermission | 'unsupported'> {
  if (!noticeSupported()) return 'unsupported';
  try { return await Notification.requestPermission(); } catch { return 'denied'; }
}

export const endsAtText = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

const opts = (body: string, extra: object = {}) => ({
  body, tag: TAG, icon: `${import.meta.env.BASE_URL}icon-192.png`, badge: `${import.meta.env.BASE_URL}icon-192.png`, ...extra,
}) as NotificationOptions;

/**
 * Posted the instant the app goes to the background. Not marked silent: iOS sends
 * silent ones straight to Notification Center, so they never appear on the lock screen.
 */
export function showRestNotice(endsAt: number, body: string) {
  if (!noticeAllowed() || endsAt <= Date.now()) return;
  try {
    const title = `Rest ends at ${endsAtText(endsAt)}`;
    if (reg) void reg.showNotification(title, opts(body, { timestamp: endsAt })).catch(() => {});
    else void navigator.serviceWorker.ready.then((r) => r.showNotification(title, opts(body, { timestamp: endsAt }))).catch(() => {});
  } catch { /* not available */ }
}

/** A test from Settings, so you can see whether notifications reach the lock screen at all. */
export async function testNotice(): Promise<'sent' | 'blocked' | 'unsupported'> {
  if (!noticeSupported()) return 'unsupported';
  if (Notification.permission !== 'granted') return 'blocked';
  try {
    const r = reg ?? (await navigator.serviceWorker.ready);
    await r.showNotification('Shred test', opts('If you can read this on the lock screen, rest notices will show there too.', { tag: 'shred-test' }));
    return 'sent';
  } catch { return 'unsupported'; }
}

export async function clearRestNotice() {
  if (!noticeSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    (await reg?.getNotifications({ tag: TAG }))?.forEach((n) => n.close());
  } catch { /* ignore */ }
}
