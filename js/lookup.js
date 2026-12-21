// Packaged foods from Open Food Facts (openfoodfacts.org, open data, no key needed).
// Only the search words or the barcode are sent, and only when you ask for a search.
const FIELDS = 'code,product_name,brands,nutriments,serving_size,serving_quantity';

/** One Open Food Facts product -> a food in this app's shape, or null if key numbers are missing. */
export function toFood(p) {
  const n = p?.nutriments || {};
  const per = ['energy-kcal_100g', 'proteins_100g', 'carbohydrates_100g', 'fat_100g'].map(k => (n[k] === '' || n[k] == null ? NaN : Number(n[k])));
  const name = String(p?.product_name || '').trim();
  if (!name || !per.every(v => Number.isFinite(v) && v >= 0) || per[0] > 950 || per[1] + per[2] + per[3] > 110) return null;
  const q = Number(p.serving_quantity), g = q > 0 && q <= 1500 ? q : 100;
  const [kcal, pr, c, f] = per.map(v => +((v * g) / 100).toFixed(1));
  const brand = (Array.isArray(p.brands) ? p.brands[0] : String(p.brands || '').split(',')[0] || '').replace(/^\w\w:/, '').trim();
  const full = brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name}, ${brand[0].toUpperCase()}${brand.slice(1)}` : name;
  return { id: 'off' + p.code, name: full.slice(0, 80), serving: g === q && p.serving_size ? String(p.serving_size).slice(0, 40) : `${g} g`, g, kcal, p: pr, c, f };
}

async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000), referrerPolicy: 'no-referrer' });
  if (r.status === 404) return {};
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
export async function searchFoods(q) {
  const d = await get(`https://search.openfoodfacts.org/search?page_size=30&fields=${FIELDS}&q=${encodeURIComponent(q.replace(/[^\p{L}\p{N}\s%'-]/gu, ' '))}`);
  return (d.hits || []).map(toFood).filter(Boolean);
}
export async function byBarcode(code) {
  const d = await get(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
  return toFood(d.product && { code, ...d.product });
}
