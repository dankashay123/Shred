import { GUIDES } from '../data/guides';
import { Sheet } from './Sheet';

export function GuideSheet({ exId, name, onClose }: { exId: string | null; name: string; onClose: () => void }) {
  const g = exId ? GUIDES[exId] : undefined;
  return (
    <Sheet open={!!exId} onClose={onClose} title={name}>
      {g ? (
        <>
          <div className="chip" style={{ marginTop: -4, marginBottom: 14 }}>{g.muscles}</div>
          <ol className="guide-cues">{g.cues.map((c) => <li key={c}>{c}</li>)}</ol>
          {g.caution && <div className="banner warn" style={{ marginTop: 14, marginBottom: 0 }}><div>{g.caution}</div></div>}
        </>
      ) : <p className="muted">No guide for this one yet.</p>}
    </Sheet>
  );
}
