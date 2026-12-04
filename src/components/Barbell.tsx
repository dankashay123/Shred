import { useEffect, useRef, useState } from 'react';

/** Plate faces, sized like real bumper/iron plates relative to a 45. */
const FACE: Record<string, { h: number; w: number }> = {
  '45': { h: 1, w: 13 }, '35': { h: 0.9, w: 12 }, '25': { h: 0.78, w: 11 }, '15': { h: 0.66, w: 10 },
  '10': { h: 0.56, w: 9 }, '5': { h: 0.44, w: 8 }, '2.5': { h: 0.34, w: 6 },
};
const face = (p: number) => FACE[String(p)] ?? { h: 0.4, w: 7 };

interface Slot { id: number; w: number; out?: boolean }

/** Keeps leaving plates around for a beat so they can slide off the sleeve. */
function usePlates(perSide: number[]) {
  const next = useRef(1);
  const [slots, setSlots] = useState<Slot[]>(() => perSide.map((w) => ({ id: next.current++, w })));
  useEffect(() => {
    setSlots((cur) => {
      const live = cur.filter((s) => !s.out);
      let same = 0;
      while (same < live.length && same < perSide.length && live[same].w === perSide[same]) same++;
      if (same === live.length && same === perSide.length) return cur;
      return [
        ...live.slice(0, same),
        ...live.slice(same).map((s) => ({ ...s, out: true })),
        ...perSide.slice(same).map((w) => ({ id: next.current++, w })),
      ];
    });
    const h = setTimeout(() => setSlots((cur) => cur.filter((s) => !s.out)), 260);
    return () => clearTimeout(h);
  }, [perSide.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  return slots;
}

/**
 * A drawn barbell, loaded as you'd load it: biggest plates nearest the collar, mirrored on
 * both sides. Plates slide on and off the sleeves as the weight changes.
 * `oneSide` draws a single sleeve (a lever or landmine you load on one end).
 */
export function Barbell({ perSide, size = 56, oneSide, label }: { perSide: number[]; size?: number; oneSide?: boolean; label?: string }) {
  const slots = usePlates(perSide);
  const sleeve = (side: 'l' | 'r') => (
    <div className={`bb-sleeve ${side}`}>
      <i className="bb-collar" />
      {slots.map((s) => {
        const f = face(s.w);
        return (
          <span key={s.id} className={`bb-plate p${String(s.w).replace('.', '_')} ${s.out ? 'out' : ''}`}
            style={{ height: Math.round(size * f.h), width: f.w }} title={`${s.w} lb`} />
        );
      })}
      <i className="bb-end" />
    </div>
  );
  return (
    <div className="bb" style={{ height: size + 4 }} aria-label={`${perSide.length ? `${perSide.join(', ')} lb on each side` : 'no plates'}`}>
      {!oneSide && sleeve('l')}
      <div className="bb-shaft">{label && <span>{label}</span>}</div>
      {sleeve('r')}
    </div>
  );
}
