// Barcode → food, via the free Open Food Facts database. Lookups are cached so a
// product you've scanned before works offline.
import { db } from './db';
import type { Food } from '../data/foods';

export interface Scanned {
  code: string;
  name: string; // brand + product
  serving: (Food & { label: string }) | null; // per serving, when the label gives one
  per100: (Food & { label: string }) | null; // per 100 g / ml
}

type Nutr = Record<string, number | string | undefined>;
interface OffProduct { product_name?: string; product_name_en?: string; brands?: string; serving_size?: string; serving_quantity?: number | string; nutriments?: Nutr }

const n = (v: unknown) => { const x = typeof v === 'string' ? parseFloat(v) : (v as number); return Number.isFinite(x) ? Math.round(x * 10) / 10 : null; };

/** Turn an Open Food Facts product into foods you can log. Exported for tests. */
export function parseProduct(code: string, p: OffProduct): Scanned | null {
  const nu = p.nutriments ?? {};
  const brand = (p.brands ?? '').split(',')[0].trim();
  const title = (p.product_name || p.product_name_en || '').trim();
  const name = [brand, title].filter(Boolean).join(' ') || `Barcode ${code}`;
  const pick = (suffix: '_serving' | '_100g', label: string) => {
    const pr = n(nu[`proteins${suffix}`]), c = n(nu[`carbohydrates${suffix}`]), f = n(nu[`fat${suffix}`]);
    let kcal = n(nu[`energy-kcal${suffix}`]);
    if (kcal == null) { const kj = n(nu[`energy${suffix}`]); if (kj != null) kcal = Math.round(kj / 4.184); }
    if (pr == null && c == null && f == null && kcal == null) return null;
    return { name: `${name}, ${label}`, p: pr ?? 0, c: c ?? 0, f: f ?? 0, ...(kcal != null ? { kcal: Math.round(kcal) } : {}), label };
  };
  const servingLabel = (p.serving_size ?? '').trim() || (n(p.serving_quantity) ? `${n(p.serving_quantity)} g` : '1 serving');
  const serving = pick('_serving', servingLabel);
  const liquid = /ml|cl|\bl\b|fl/i.test(p.serving_size ?? '');
  const per100 = pick('_100g', liquid ? '100 ml' : '100 g');
  // Some products only list per-100g values plus a serving weight: work out the serving.
  const q = n(p.serving_quantity);
  const derived = !serving && per100 && q && q > 0 && q < 2000
    ? { name: `${name}, ${servingLabel}`, p: n((per100.p * q) / 100)!, c: n((per100.c * q) / 100)!, f: n((per100.f * q) / 100)!, ...(per100.kcal != null ? { kcal: Math.round((per100.kcal * q) / 100) } : {}), label: servingLabel }
    : null;
  if (!serving && !per100) return null;
  return { code, name, serving: serving ?? derived, per100 };
}

const cacheKey = 'barcodes';
const getCache = async () => ((await db.kv.get(cacheKey))?.value as Record<string, Scanned | null> | undefined) ?? {};

export type LookupResult = { ok: true; item: Scanned } | { ok: false; reason: 'notfound' | 'nodata' | 'offline' };

export async function lookupBarcode(code: string): Promise<LookupResult> {
  const cache = await getCache();
  if (cache[code]) return { ok: true, item: cache[code]! };
  let body: { status?: number; product?: OffProduct };
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_en,brands,serving_size,serving_quantity,nutriments`);
    if (r.status === 404) return { ok: false, reason: 'notfound' };
    if (!r.ok) return { ok: false, reason: 'offline' };
    body = await r.json();
  } catch {
    return { ok: false, reason: 'offline' };
  }
  if (body.status !== 1 || !body.product) return { ok: false, reason: 'notfound' };
  const item = parseProduct(code, body.product);
  if (!item) return { ok: false, reason: 'nodata' };
  await db.kv.put({ key: cacheKey, value: { ...(await getCache()), [code]: item } });
  return { ok: true, item };
}

/** EAN/UPC digits only, 8–14 long. */
export const cleanCode = (s: string) => { const d = s.replace(/\D/g, ''); return d.length >= 8 && d.length <= 14 ? d : null; };
