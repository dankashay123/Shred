import type { ReactNode } from 'react';

export function Ring({ fraction, children, track = 'rgba(0,0,0,0.22)', color = '#fff' }: { fraction: number; children: ReactNode; track?: string; color?: string }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, Math.max(0, fraction));
  return (
    <div className="ring">
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} fill="none" stroke={track} strokeWidth="5" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - f)} style={{ transition: 'stroke-dashoffset 0.25s linear' }} />
      </svg>
      <div className="inner">{children}</div>
    </div>
  );
}
