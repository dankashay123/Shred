// Audio cues + screen wake lock. iOS web apps can't vibrate, so sound carries the timer cues.

let ctx: AudioContext | null = null;

/** Must be called from a user gesture once, so iOS allows audio later. */
export function unlockAudio() {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.01);
  } catch {
    /* no audio */
  }
}

export function beep(freq = 880, ms = 120, vol = 0.25) {
  if (!ctx) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = freq;
    const t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + ms / 1000 + 0.02);
    navigator.vibrate?.(ms);
  } catch {
    /* ignore */
  }
}

export const cue = {
  tick: () => beep(660, 90),
  go: () => {
    beep(990, 160, 0.3);
    setTimeout(() => beep(1320, 260, 0.3), 180);
  },
  warn: () => beep(520, 140),
};

let lock: WakeLockSentinel | null = null;

export async function keepAwake(on: boolean) {
  try {
    if (on && 'wakeLock' in navigator) {
      if (!lock || lock.released) lock = await navigator.wakeLock.request('screen');
    } else if (!on && lock) {
      await lock.release();
      lock = null;
    }
  } catch {
    /* not supported */
  }
}
