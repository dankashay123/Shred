import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  RESET_WAIT, cancelReset, checkPasscode, disableFaceId, enableFaceId, faceIdAvailable, getLock, lockNow,
  removeLock, requestReset, setPasscode, settleReset, unlock, unlockWithFaceId, usePhotosOpen, type PhotoLock,
} from '../lib/lock';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

/** The photo lock (null = none set, undefined = still loading). */
export function usePhotoLock() {
  const lock = useLiveQuery(() => getLock(), []);
  useEffect(() => { if (lock?.resetAt && Date.now() >= lock.resetAt) void settleReset(); }, [lock]);
  return lock;
}

const hoursLeft = (at: number) => Math.max(1, Math.ceil((at - Date.now()) / 3600e3));

function useFaceId() {
  const [ok, setOk] = useState(false);
  useEffect(() => { void faceIdAvailable().then(setOk); }, []);
  return ok;
}

/** Passcode entry. Face ID first when it's on. */
export function UnlockSheet({ open, onClose, lock }: { open: boolean; onClose: () => void; lock: PhotoLock | null | undefined }) {
  const [pass, setPass] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const close = () => { setPass(''); setErr(null); setForgot(false); onClose(); };

  useEffect(() => {
    if (open && lock?.faceId) void unlockWithFaceId().then((ok) => ok && close());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = async () => {
    if (await checkPasscode(pass)) { unlock(); close(); } else { setErr('Wrong passcode.'); setPass(''); }
  };

  return (
    <Sheet open={open} onClose={close} title="Unlock photos">
      {!forgot ? (
        <div className="stack">
          <input className="textin passin" type="password" autoComplete="current-password" placeholder="Passcode" autoFocus
            value={pass} onChange={(e) => { setPass(e.target.value); setErr(null); }} onKeyDown={(e) => e.key === 'Enter' && submit()} />
          {err && <div className="muted" style={{ color: 'var(--warn)', fontSize: 13.5 }}>{err}</div>}
          <button className="btn sm" disabled={!pass} onClick={submit}>Unlock</button>
          {lock?.faceId && (
            <button className="btn sm ghost" onClick={async () => { if (await unlockWithFaceId()) close(); else setErr('Face ID didn’t work. Use your passcode.'); }}>
              <Icon name="lock" size={16} /> Use Face ID
            </button>
          )}
          {lock?.resetAt ? (
            <p className="muted" style={{ fontSize: 13, margin: 0 }}>
              Reset requested. The lock comes off in about {hoursLeft(lock.resetAt)} h. Unlocking now cancels it.
            </p>
          ) : (
            <button className="linkbtn" style={{ fontSize: 13.5 }} onClick={() => setForgot(true)}>Forgot passcode?</button>
          )}
        </div>
      ) : (
        <div className="stack">
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.5, margin: 0 }}>
            You can reset it, but not instantly: the lock comes off {RESET_WAIT / 3600e3} hours after you ask, so someone borrowing your phone can't just do this. Unlocking with the passcode{lock?.faceId ? ' or Face ID' : ''} before then cancels the reset. Your photos are never deleted.
          </p>
          <button className="btn sm" onClick={async () => { await requestReset(); close(); }}>Reset in {RESET_WAIT / 3600e3} hours</button>
          <button className="btn sm ghost" onClick={() => setForgot(false)}>Back</button>
        </div>
      )}
    </Sheet>
  );
}

/** Stand-in for the photos while they're locked. */
export function LockedPhotos({ count, lock }: { count: number; lock: PhotoLock | null | undefined }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="card lockedphotos" onClick={() => setOpen(true)}>
        <span className="lockicon"><Icon name="lock" size={22} /></span>
        <span>
          <b>{count ? `${count} photo${count === 1 ? '' : 's'} locked` : 'Photos locked'}</b>
          <span className="muted">{lock?.resetAt ? `Lock comes off in about ${hoursLeft(lock.resetAt)} h` : 'Tap to unlock'}</span>
        </span>
      </button>
      <UnlockSheet open={open} onClose={() => setOpen(false)} lock={lock} />
    </>
  );
}

/** Small "Lock" button for when photos are open. */
export function LockButton({ lock }: { lock: PhotoLock | null | undefined }) {
  const open = usePhotosOpen(lock);
  if (!lock || !open) return null;
  return <button className="chip" onClick={lockNow}><Icon name="lock" size={12} /> Lock</button>;
}

/** Settings card. */
export function PhotoLockCard() {
  const lock = usePhotoLock();
  const open = usePhotosOpen(lock);
  const hasFaceId = useFaceId();
  const [mode, setMode] = useState<null | 'set' | 'unlock'>(null);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  if (lock === undefined) return null;

  const done = (m: string) => { setMode(null); setA(''); setB(''); setMsg(m); };
  const save = async () => {
    if (a.length < 4) return setMsg('Use at least 4 characters.');
    if (a !== b) return setMsg('The two passcodes don’t match.');
    await setPasscode(a, lock);
    done(lock ? 'Passcode changed.' : 'Photos are locked. They open with your passcode and lock again when you leave the app.');
  };

  return (
    <div className="card stack">
      <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <span className="lockicon"><Icon name="lock" size={20} /></span>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600 }}>Photo lock</div>
          <div className="muted" style={{ fontSize: 13.5, marginTop: 2 }}>
            {lock ? 'On. Progress photos need your passcode, and lock again after a minute in the background.' : 'Hide progress photos behind a passcode, for when someone else is scrolling your phone.'}
          </div>
        </div>
      </div>

      {mode === 'set' ? (
        <>
          <input className="textin passin" type="password" autoComplete="new-password" placeholder={lock ? 'New passcode' : 'Passcode (4+ characters)'} value={a} onChange={(e) => { setA(e.target.value); setMsg(null); }} />
          <input className="textin passin" type="password" autoComplete="new-password" placeholder="Same again" value={b} onChange={(e) => { setB(e.target.value); setMsg(null); }} onKeyDown={(e) => e.key === 'Enter' && save()} />
          <button className="btn sm" onClick={save}>{lock ? 'Change passcode' : 'Lock photos'}</button>
          <button className="btn sm ghost" onClick={() => done('')}>Cancel</button>
        </>
      ) : !lock ? (
        <button className="btn sm" onClick={() => { setMode('set'); setMsg(null); }}>Set a passcode</button>
      ) : !open ? (
        <button className="btn sm ghost" onClick={() => setMode('unlock')}>Unlock to change settings</button>
      ) : (
        <>
          {hasFaceId && (
            <button className="spread" style={{ width: '100%', textAlign: 'left' }} onClick={async () => {
              try {
                if (lock.faceId) { await disableFaceId(); setMsg('Face ID unlock is off.'); }
                else { await enableFaceId(); setMsg('Face ID unlock is on.'); }
              } catch { setMsg('Face ID couldn’t be set up on this phone. The passcode still works.'); }
            }}>
              <span style={{ fontSize: 14 }}>Unlock with Face ID</span>
              <span className={`toggle ${lock.faceId ? 'on' : ''}`} />
            </button>
          )}
          <div className="row" style={{ gap: 8 }}>
            <button className="btn sm ghost" style={{ flex: 1 }} onClick={() => { setMode('set'); setMsg(null); }}>New passcode</button>
            <button className="btn sm ghost" style={{ flex: 1 }} onClick={async () => { if (confirm('Turn off the photo lock? Photos stay where they are.')) { await removeLock(); done('Photo lock is off.'); } }}>Turn off</button>
          </div>
          {lock.resetAt && <button className="btn sm ghost" onClick={async () => { await cancelReset(); setMsg('Reset cancelled.'); }}>Cancel the pending reset</button>}
        </>
      )}
      {msg && <div className="muted" style={{ fontSize: 13 }}>{msg}</div>}
      <UnlockSheet open={mode === 'unlock'} onClose={() => setMode(null)} lock={lock} />
    </div>
  );
}
