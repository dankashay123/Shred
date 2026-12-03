import { useEffect, useRef, useState } from 'react';
import type { IScannerControls } from '@zxing/browser';
import { cleanCode, lookupBarcode, type Scanned } from '../lib/barcode';
import type { Food } from '../data/foods';
import { macroLine } from './FoodSheet';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

/** The decoder is big, so it only loads the first time you scan. */
async function makeReader() {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
}

type Stage =
  | { k: 'camera' }
  | { k: 'looking'; code: string }
  | { k: 'found'; item: Scanned }
  | { k: 'problem'; code: string | null; msg: string };

/** Scan a package barcode, look it up, and hand back a food (per serving or per 100 g). */
export function ScanSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (f: Food, servings: number) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | null>(null);
  const [stage, setStage] = useState<Stage>({ k: 'camera' });
  const [camErr, setCamErr] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [which, setWhich] = useState<'serving' | 'per100'>('serving');
  const [n, setN] = useState(1);

  const stop = () => { controls.current?.stop(); controls.current = null; };
  const close = () => { stop(); setStage({ k: 'camera' }); setTyped(''); setCamErr(null); setN(1); onClose(); };

  const found = async (raw: string) => {
    const code = cleanCode(raw);
    if (!code) return setStage({ k: 'problem', code: null, msg: 'That doesn’t look like a food barcode. Try again or type the numbers.' });
    stop();
    navigator.vibrate?.(30);
    setStage({ k: 'looking', code });
    const r = await lookupBarcode(code);
    if (r.ok) { setWhich(r.item.serving ? 'serving' : 'per100'); setN(1); setStage({ k: 'found', item: r.item }); }
    else setStage({
      k: 'problem', code,
      msg: r.reason === 'offline' ? 'No connection, so the product can’t be looked up. Products you’ve scanned before work offline.'
        : r.reason === 'nodata' ? 'Found the product, but it has no nutrition facts in the database. Add it as a custom food.'
        : 'Not in the Open Food Facts database. Add it as a custom food from the label.',
    });
  };

  // Live camera while on the camera stage.
  useEffect(() => {
    if (!open || stage.k !== 'camera') return;
    let dead = false;
    setCamErr(null);
    (async () => {
      try {
        const reader = await makeReader();
        if (dead || !video.current) return;
        const c = await reader.decodeFromConstraints(
          { video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
          video.current,
          (res) => { if (res && !dead) void found(res.getText()); },
        );
        if (dead) c.stop(); else controls.current = c;
      } catch (e) {
        const name = (e as Error).name;
        setCamErr(name === 'NotAllowedError' ? 'Camera access is off. Allow it for Shred in Settings → Safari → Camera, or take a photo of the barcode instead.' : 'The camera couldn’t start. Take a photo of the barcode or type the numbers.');
      }
    })();
    return () => { dead = true; stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stage.k]);

  const fromPhoto = async (file: File) => {
    const url = URL.createObjectURL(file);
    try {
      const reader = await makeReader();
      const res = await reader.decodeFromImageUrl(url);
      await found(res.getText());
    } catch {
      setStage({ k: 'problem', code: null, msg: 'Couldn’t read a barcode in that photo. Get close, fill the frame, avoid glare.' });
    } finally { URL.revokeObjectURL(url); }
  };

  const manual = (
    <div className="row" style={{ gap: 8 }}>
      <input className="textin" inputMode="numeric" placeholder="Or type the barcode numbers" value={typed} onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && cleanCode(typed) && found(typed)} />
      <button className="btn sm" style={{ width: 'auto', padding: '0 18px' }} disabled={!cleanCode(typed)} onClick={() => found(typed)}>Look up</button>
    </div>
  );
  const photoBtn = (
    <label className="btn sm ghost">
      <Icon name="plus" size={16} /> Photo of the barcode
      <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void fromPhoto(f); }} />
    </label>
  );

  return (
    <Sheet open={open} onClose={close} title="Scan barcode">
      {stage.k === 'camera' && (
        <div className="stack">
          <div className="scanbox">
            <video ref={video} playsInline muted autoPlay />
            <div className="scanframe"><i /></div>
            {camErr && <div className="scanerr">{camErr}</div>}
          </div>
          <p className="muted" style={{ fontSize: 13, margin: 0, textAlign: 'center' }}>Line up the barcode inside the frame. It scans on its own.</p>
          {manual}
          {photoBtn}
        </div>
      )}
      {stage.k === 'looking' && <p className="muted" style={{ fontSize: 14 }}>Looking up {stage.code}…</p>}
      {stage.k === 'problem' && (
        <div className="stack">
          <div className="verdict nodata"><b>{stage.code ? `Barcode ${stage.code}` : 'No barcode'}</b><p>{stage.msg}</p></div>
          <button className="btn sm" onClick={() => setStage({ k: 'camera' })}>Scan again</button>
          {manual}
        </div>
      )}
      {stage.k === 'found' && (() => {
        const it = stage.item;
        const f = (which === 'serving' ? it.serving : it.per100) ?? it.per100 ?? it.serving!;
        return (
          <div className="stack">
            <div>
              <div style={{ fontWeight: 600, fontSize: 16 }}>{it.name}</div>
              <div className="faint" style={{ fontFamily: 'var(--mono)', fontSize: 11.5, marginTop: 3 }}>{it.code}</div>
            </div>
            {it.serving && it.per100 && (
              <div className="seg">
                <button className={which === 'serving' ? 'on' : ''} onClick={() => setWhich('serving')}>{it.serving.label}</button>
                <button className={which === 'per100' ? 'on' : ''} onClick={() => setWhich('per100')}>{it.per100.label}</button>
              </div>
            )}
            <div className="servings">
              <button className="edicon" aria-label="Fewer servings" onClick={() => setN(Math.max(0.5, n - 0.5))}><Icon name="minus" size={14} /></button>
              <b className="num">{n}</b><span className="faint">× {f.label}</span>
              <button className="edicon" aria-label="More servings" onClick={() => setN(n + 0.5)}><Icon name="plus" size={14} /></button>
            </div>
            <div className="muted" style={{ fontFamily: 'var(--mono)', fontSize: 13 }}>{macroLine(f, n)}</div>
            <button className="btn sm" onClick={() => { const { label: _l, ...food } = f; void _l; onPick(food, n); close(); }}>Add</button>
            <button className="btn sm ghost" onClick={() => setStage({ k: 'camera' })}>Scan another</button>
            <p className="faint" style={{ fontSize: 12, margin: 0 }}>From Open Food Facts, a free crowd-sourced database. Check it against the label if something looks off.</p>
          </div>
        );
      })()}
    </Sheet>
  );
}
