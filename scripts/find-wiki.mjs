// Ảnh trong bài Wikipedia tiếng Việt của từng làng + chuyên mục nghề chung trên Commons.
const UA = 'LangNgheHaNoi-build/1.0 (student project; https://github.com/Nhat-Ninh/LangNgheHaNoi)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function api(base, params, tries = 7) {
  const u = new URL(base); for (const [k, v] of Object.entries({ format: 'json', ...params })) u.searchParams.set(k, v);
  for (let i = 0; i < tries; i++) {
    const r = await fetch(u, { headers: { 'User-Agent': UA } });
    if (r.status === 429) { await sleep(4000 * (i + 1)); continue; }
    if (!r.ok) throw new Error(r.status);
    await sleep(1100); return r.json();
  }
  throw new Error('429');
}
const VI = 'https://vi.wikipedia.org/w/api.php', CM = 'https://commons.wikimedia.org/w/api.php';
const ARTICLES = {
  chuyenmy: ['Chuyên Mỹ', 'Chuyên Mỹ, Phú Xuyên', 'Làng khảm trai Chuyên Mỹ'],
  sondong: ['Sơn Đồng', 'Sơn Đồng, Hoài Đức', 'Làng nghề Sơn Đồng'],
  hathai: ['Hạ Thái', 'Hạ Thái, Thường Tín', 'Làng sơn mài Hạ Thái'],
  changson: ['Chàng Sơn', 'Chàng Sơn, Thạch Thất'],
  thachxa: ['Thạch Xá', 'Thạch Xá, Thạch Thất', 'Chùa Tây Phương'],
  kieuky: ['Kiêu Kỵ', 'Kiêu Kỵ, Gia Lâm', 'Làng nghề dát vàng Kiêu Kỵ'],
  dasy: ['Đa Sỹ', 'Đa Sỹ, Hà Đông', 'Làng rèn Đa Sỹ'],
  chuong: ['Làng Chuông', 'Chuông, Thanh Oai', 'Nón lá', 'Nón làng Chuông'],
  phuvinh: ['Phú Vinh', 'Phú Vinh, Chương Mỹ', 'Phú Nghĩa'],
};
const CATS = {
  chuong: ['Category:Conical hats of Vietnam', 'Category:Nón lá', 'Category:Nón lá Huế'],
  hathai: ['Category:Vietnamese lacquerware', 'Category:Lacquer paintings of Vietnam', 'Category:Lacquerware of Vietnam'],
  chuyenmy: ['Category:Mother-of-pearl inlay of Vietnam', 'Category:Khảm trai', 'Category:Mother-of-pearl inlay'],
  changson: ['Category:Hand fans of Vietnam', 'Category:Paper fans', 'Category:Folding fans'],
  thachxa: ['Category:Tây Phương Temple', 'Category:Chùa Tây Phương'],
  kieuky: ['Category:Gold leaf', 'Category:Gilding'],
  sondong: ['Category:Wood carving in Vietnam', 'Category:Statues in Vietnam'],
  dasy: ['Category:Blacksmiths in Vietnam', 'Category:Blacksmithing in Vietnam'],
  phuvinh: ['Category:Rattan furniture in Vietnam', 'Category:Bamboo weaving in Vietnam', 'Category:Basketry of Vietnam'],
};
const keep = p => { const ii = p.imageinfo?.[0]; if (!ii) return null; const m = ii.extmetadata || {}; const lic = strip(m.LicenseShortName?.value);
  if (!/^(cc|public domain|pd)/i.test(lic) || !/jpeg|png|webp/.test(ii.mime) || ii.width < 700) return null;
  return { title: p.title.replace(/^File:/, ''), w: ii.width, h: ii.height, license: lic, author: strip(m.Artist?.value).slice(0, 60), desc: strip(m.ImageDescription?.value).slice(0, 90), page: ii.descriptionurl }; };
const out = {};
for (const id of Object.keys({ ...ARTICLES, ...CATS })) {
  const files = new Map(); const log = [];
  for (const t of ARTICLES[id] || []) {
    try {
      const j = await api(VI, { action: 'query', titles: t, prop: 'images', imlimit: 40, redirects: 1 });
      const names = Object.values(j.query?.pages || {}).flatMap(p => (p.images || []).map(i => i.title)).filter(n => /\.(jpe?g|png|webp)$/i.test(n) && !/icon|logo|flag|map|bản đồ|symbol|commons-logo/i.test(n));
      if (!names.length) continue; log.push(`${t}:${names.length}`);
      for (let i = 0; i < names.length; i += 20) {
        const k = await api(CM, { action: 'query', titles: names.slice(i, i + 20).join('|'), prop: 'imageinfo', iiprop: 'size|extmetadata|mime|url' });
        Object.values(k.query?.pages || {}).map(keep).filter(Boolean).forEach(x => files.set(x.title, { ...x, from: 'vi:' + t }));
      }
    } catch (e) { log.push(t + ' lỗi ' + e.message); }
  }
  for (const c of CATS[id] || []) {
    try {
      const j = await api(CM, { action: 'query', generator: 'categorymembers', gcmtitle: c, gcmtype: 'file', gcmlimit: 25, prop: 'imageinfo', iiprop: 'size|extmetadata|mime|url' });
      Object.values(j.query?.pages || {}).map(keep).filter(Boolean).forEach(x => files.set(x.title, { ...x, from: c })); log.push(c + ':' + Object.keys(j.query?.pages || {}).length);
    } catch (e) { log.push(c + ' lỗi'); }
  }
  out[id] = [...files.values()]; console.error(id.padEnd(10), out[id].length, log.join(' | '));
}
console.log(JSON.stringify(out, null, 1));
