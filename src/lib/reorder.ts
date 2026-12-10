// One-time move of logged 6-week-plan workouts to the new day order
// (chest/tri → back/bi → legs/shoulders): workout 2 ↔ 3 and 5 ↔ 6.
// Runs at startup and after restoring an older backup; a flag in kv makes it run once.
import { db, type Session } from './db';
import type { PlanState } from './plan';

const FLAG = 'dayOrder';
const VERSION = 2;
const SWAP: Record<number, number> = { 2: 3, 3: 2, 5: 6, 6: 5 };
export const swapDay = (n: number) => SWAP[n] ?? n;

export async function migrateDayOrder(): Promise<boolean> {
  return db.transaction('rw', [db.sessions, db.kv], async () => {
    if ((await db.kv.get(FLAG))?.value === VERSION) return false;
    const all = await db.sessions.toArray();
    const moved = all.filter((s) => s.plan !== 'custom' && SWAP[s.workout]).map((s): Session => ({ ...s, workout: swapDay(s.workout) }));
    if (moved.length) await db.sessions.bulkPut(moved);
    const plan = (await db.kv.get('plan'))?.value as PlanState | undefined;
    if (plan?.slots && Object.keys(plan.slots).length) {
      const slots = Object.fromEntries(Object.entries(plan.slots).map(([k, v]) => {
        const [w, d] = k.split('-').map(Number);
        return [`${w}-${swapDay(d)}`, v];
      }));
      await db.kv.put({ key: 'plan', value: { ...plan, slots } });
    }
    await db.kv.put({ key: FLAG, value: VERSION });
    return true;
  });
}
