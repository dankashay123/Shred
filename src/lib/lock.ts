// Passcode lock for progress photos. A privacy screen for when someone else
// is holding your phone, not encryption: the photos themselves are unchanged.
import { useSyncExternalStore } from 'react';
import { db } from './db';

export interface PhotoLock {
  salt: string; // base64
  hash: string; // base64 PBKDF2-SHA256
  iter: number;
  faceId?: string; // base64 WebAuthn credential id, when Face ID unlock is on
  resetAt?: number; // "forgot passcode": the lock comes off after this time
}

export const RESET_WAIT = 24 * 3600e3;
const RELOCK_AFTER_HIDDEN = 60e3; // locking again when the app has been in the background this long
const RELOCK_AFTER = 10 * 60e3; // and after this long unlocked, whatever happens

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(pass: string, salt: Uint8Array, iter: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}

export const getLock = async () => ((await db.kv.get('photoLock'))?.value as PhotoLock | undefined) ?? null;
const putLock = (l: PhotoLock | null) => (l ? db.kv.put({ key: 'photoLock', value: l }) : db.kv.delete('photoLock'));

/** A pending "forgot passcode" reset that has run its 24 hours removes the lock. */
export async function settleReset(): Promise<PhotoLock | null> {
  const l = await getLock();
  if (l?.resetAt && Date.now() >= l.resetAt) { await putLock(null); return null; }
  return l;
}

export async function setPasscode(pass: string, keep?: PhotoLock | null) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iter = 150_000;
  await putLock({ salt: b64(salt), hash: await derive(pass, salt, iter), iter, ...(keep?.faceId ? { faceId: keep.faceId } : {}) });
  unlock();
}

export async function checkPasscode(pass: string): Promise<boolean> {
  const l = await getLock();
  if (!l) return true;
  const ok = (await derive(pass, unb64(l.salt), l.iter)) === l.hash;
  if (ok && l.resetAt) await putLock({ ...l, resetAt: undefined }); // you remembered it: cancel the reset
  return ok;
}

export const removeLock = () => putLock(null);
export async function requestReset() { const l = await getLock(); if (l) await putLock({ ...l, resetAt: Date.now() + RESET_WAIT }); }
export async function cancelReset() { const l = await getLock(); if (l) await putLock({ ...l, resetAt: undefined }); }

// ---------- Face ID (WebAuthn platform authenticator, checked on this device only) ----------

export async function faceIdAvailable(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch { return false; }
}

export async function enableFaceId(): Promise<void> {
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'Shred' },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Shred photos', displayName: 'Shred photos' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000,
    },
  }) as PublicKeyCredential | null;
  if (!cred) throw new Error('Face ID was not set up.');
  const l = await getLock();
  if (l) await putLock({ ...l, faceId: b64(cred.rawId) });
}

export async function disableFaceId() { const l = await getLock(); if (l) await putLock({ ...l, faceId: undefined }); }

export async function unlockWithFaceId(): Promise<boolean> {
  const l = await getLock();
  if (!l?.faceId) return false;
  try {
    const got = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: unb64(l.faceId) }],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    if (!got) return false;
    if (l.resetAt) await putLock({ ...l, resetAt: undefined });
    unlock();
    return true;
  } catch { return false; }
}

// ---------- unlocked state for this app session ----------

let unlockedAt = 0;
let hiddenAt = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function unlock() { unlockedAt = Date.now(); emit(); }
export function lockNow() { unlockedAt = 0; emit(); }
const isUnlocked = () => unlockedAt > 0 && Date.now() - unlockedAt < RELOCK_AFTER;

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > RELOCK_AFTER_HIDDEN) lockNow();
  });
  setInterval(() => { if (unlockedAt && !isUnlocked()) lockNow(); }, 15e3);
}

/** True when photos can be shown: no lock is set, or you've unlocked it recently. */
export function usePhotosOpen(lock: PhotoLock | null | undefined): boolean {
  const open = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, isUnlocked);
  return lock === null || open;
}
