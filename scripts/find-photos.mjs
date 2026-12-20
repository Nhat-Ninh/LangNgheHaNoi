// Tìm ảnh ứng viên trên Wikimedia Commons (tìm tệp theo từ khóa + duyệt vài chuyên mục đã biết đúng).
// Chạy: node scripts/find-photos.mjs > scripts/photo-candidates.json   (mất khoảng 2-3 phút vì phải chờ giới hạn tốc độ)
const UA = 'LangNgheHaNoi-build/1.0 (student project; https://github.com/Nhat-Ninh/LangNgheHaNoi)';
const API = 'https://commons.wikimedia.org/w/api.php';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

async function api(params, tries = 6) {
  const u = new URL(API);
  for (const [k, v] of Object.entries({ format: 'json', ...params })) u.searchParams.set(k, v);
  for (let i = 0; i < tries; i++) {
    const r = await fetch(u, { headers: { 'User-Agent': UA } });
    if (r.status === 429) { await sleep(3500 * (i + 1)); continue; }
    if (!r.ok) throw new Error(r.status);
    await sleep(1000);
    return r.json();
  }
  throw new Error('429 mãi');
}

const Q = {
  battrang: { cat: ['Category:Bát Tràng', 'Category:Bát Tràng porcelain'], q: [] },
  vanphuc: { cat: [], q: ['Silk weaving Ha Dong', 'lụa Vạn Phúc', 'Van Phuc silk village'] },
  chuyenmy: { cat: [], q: ['khảm trai Chuyên Mỹ', 'mother-of-pearl inlay Vietnam craft', 'khảm trai Phú Xuyên'] },
  sondong: { cat: [], q: ['làng nghề Sơn Đồng', 'tượng gỗ Sơn Đồng', 'Sơn Đồng wood statue Hoài Đức'] },
  quangphucau: { cat: [], q: ['Quảng Phú Cầu', 'làng hương Quảng Phú Cầu', 'incense sticks drying Hanoi village'] },
  phuvinh: { cat: [], q: ['Phú Vinh Chương Mỹ mây tre', 'rattan bamboo weaving Hanoi village', 'mây tre đan Phú Nghĩa'] },
  hathai: { cat: [], q: ['Hạ Thái sơn mài', 'lacquer Ha Thai Thuong Tin', 'sơn mài Thường Tín'] },
  changson: { cat: [], q: ['Chàng Sơn Thạch Thất', 'quạt giấy Chàng Sơn', 'Chang Son paper fan Vietnam'] },
  thachxa: { cat: [], q: ['Thạch Xá chuồn chuồn tre', 'Chùa Tây Phương', 'Tay Phuong pagoda Thach That'] },
  kieuky: { cat: [], q: ['Kiêu Kỵ dát vàng', 'Kieu Ky gold leaf', 'làng nghề dát vàng Kiêu Kỵ Gia Lâm'] },
  dasy: { cat: ['Category:Đa Sỹ Village'], q: ['Đa Sỹ làng rèn', 'Kiến Hưng blacksmith'] },
  chuong: { cat: [], q: ['nón làng Chuông', 'Chuong conical hat Thanh Oai', 'chợ nón làng Chuông'] },
};

const info = p => {
  const ii = p.imageinfo?.[0]; if (!ii) return null;
  const m = ii.extmetadata || {};
  return {
    title: p.title.replace(/^File:/, ''), w: ii.width, h: ii.height, mime: ii.mime,
    license: strip(m.LicenseShortName?.value), author: strip(m.Artist?.value).slice(0, 70),
    desc: strip(m.ImageDescription?.value).slice(0, 110), page: ii.descriptionurl,
  };
};
const GOOD = x => x && /^(cc|public domain|pd)/i.test(x.license) && /jpeg|png|webp/.test(x.mime) && x.w >= 800;

const out = {};
for (const [id, cfg] of Object.entries(Q)) {
  const seen = new Map();
  const add = x => { if (GOOD(x) && !seen.has(x.title)) seen.set(x.title, x); };
  for (const cat of cfg.cat) {
    const j = await api({ action: 'query', generator: 'categorymembers', gcmtitle: cat, gcmtype: 'file', gcmlimit: 40, prop: 'imageinfo', iiprop: 'size|extmetadata|mime|url' });
    Object.values(j.query?.pages || {}).map(info).forEach(add);
  }
  for (const q of cfg.q) {
    const j = await api({ action: 'query', generator: 'search', gsrsearch: q, gsrnamespace: 6, gsrlimit: 14, prop: 'imageinfo', iiprop: 'size|extmetadata|mime|url' });
    Object.values(j.query?.pages || {}).map(info).forEach(add);
  }
  out[id] = [...seen.values()];
  console.error(id.padEnd(12), out[id].length);
}
console.log(JSON.stringify(out, null, 1));
