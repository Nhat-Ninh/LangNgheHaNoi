// Tìm ảnh Commons gắn tọa độ trong bán kính quanh từng làng (ảnh chụp thật tại làng), giữ giấy phép tự do.
const UA = 'LangNgheHaNoi-build/1.0 (student project; https://github.com/Nhat-Ninh/LangNgheHaNoi)';
const API = 'https://commons.wikimedia.org/w/api.php';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function api(params, tries = 7) {
  const u = new URL(API); for (const [k, v] of Object.entries({ format: 'json', ...params })) u.searchParams.set(k, v);
  for (let i = 0; i < tries; i++) {
    const r = await fetch(u, { headers: { 'User-Agent': UA } });
    if (r.status === 429) { await sleep(4000 * (i + 1)); continue; }
    if (!r.ok) throw new Error(r.status);
    await sleep(1100); return r.json();
  }
  throw new Error('429');
}
const V = JSON.parse((await import('node:fs')).readFileSync(new URL('../public/data/villages.json', import.meta.url), 'utf8'));
const R = { chuyenmy: 2500, sondong: 2500, hathai: 2500, changson: 2500, thachxa: 2500, kieuky: 2500, dasy: 2000, chuong: 2500, phuvinh: 2500, quangphucau: 2500, vanphuc: 2000, battrang: 1500 };
const out = {};
for (const v of V) {
  const g = await api({ action: 'query', list: 'geosearch', gscoord: `${v.lat}|${v.lng}`, gsradius: R[v.id] || 2500, gsnamespace: 6, gslimit: 60 });
  const titles = (g.query?.geosearch || []).map(x => x.title);
  const dist = Object.fromEntries((g.query?.geosearch || []).map(x => [x.title, Math.round(x.dist)]));
  const files = [];
  for (let i = 0; i < titles.length; i += 20) {
    const j = await api({ action: 'query', titles: titles.slice(i, i + 20).join('|'), prop: 'imageinfo', iiprop: 'size|extmetadata|mime|url' });
    for (const p of Object.values(j.query?.pages || {})) {
      const ii = p.imageinfo?.[0]; if (!ii) continue; const m = ii.extmetadata || {}; const lic = strip(m.LicenseShortName?.value);
      if (!/^(cc|public domain|pd)/i.test(lic) || !/jpeg|png|webp/.test(ii.mime) || ii.width < 700) continue;
      files.push({ title: p.title.replace(/^File:/, ''), d: dist[p.title], w: ii.width, h: ii.height, license: lic, author: strip(m.Artist?.value).slice(0, 60), desc: strip(m.ImageDescription?.value).slice(0, 90), page: ii.descriptionurl });
    }
  }
  out[v.id] = files.sort((a, b) => a.d - b.d);
  console.error(v.id.padEnd(12), titles.length, '→', files.length);
}
console.log(JSON.stringify(out, null, 1));
