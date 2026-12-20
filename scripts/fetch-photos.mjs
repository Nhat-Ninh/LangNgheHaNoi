// Tải ảnh giấy phép tự do đã chọn từ Wikimedia Commons về public/img và ghi public/data/photos.json
// (tác giả, giấy phép, trang gốc) để trang hiển thị đúng ghi công. Chạy: node scripts/fetch-photos.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'LangNgheHaNoi-build/1.0 (student project; https://github.com/Nhat-Ninh/LangNgheHaNoi)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

// [làng, tên tệp trên Commons, chú thích tiếng Việt, loại: 'tại làng' | 'minh họa nghề']
const PICKS = [
  ['battrang', 'Bat Trang pottery and ceramics village in 2016 02.jpg', 'Gốm sứ bày trong cửa hàng ở Bát Tràng, 2016', 'tại làng'],
  ['battrang', 'Bat-Trang-Ceramic-Village1.jpg', 'Chở gốm sứ trên phố làng Bát Tràng', 'tại làng'],
  ['battrang', 'Bat Trang porcelain.jpg', 'Gốm sứ Bát Tràng xếp trong xưởng', 'tại làng'],
  ['battrang', 'Bát Tràng DSC 0092.JPG', 'Gốm sứ Bát Tràng', 'tại làng'],
  ['battrang', 'Bat Trang pottery and ceramics village in 2016 10.jpg', 'Phù điêu gốm trang trí trên tường làng Bát Tràng', 'tại làng'],
  ['vanphuc', 'Van Phuc weaver at Jacquard loom.jpg', 'Thợ dệt bên khung dệt Jacquard ở Vạn Phúc', 'tại làng'],
  ['vanphuc', 'Silk weaving, 2003 Ha Dong.jpg', 'Khung dệt lụa ở Hà Đông, 2003', 'tại làng'],
  ['vanphuc', 'LụaVạnPhúc-2198867187 a0d4cdce3b o.jpg', 'Sợi tơ trên khung dệt lụa Vạn Phúc', 'tại làng'],
  ['quangphucau', 'Drying incense 01.jpg', 'Phơi tăm hương ngoài sân, khu làng hương Quảng Phú Cầu', 'tại làng'],
  ['quangphucau', 'Drying incense 12.jpg', 'Những bó hương xòe ra phơi nắng', 'tại làng'],
  ['quangphucau', 'Incense in Vietnam.jpg', 'Hương thẻ nhuộm đỏ phơi ở sân', 'tại làng'],
  ['phuvinh', 'Bamboo and rattan village Phu Vinh,Chuong My,Ha Noi,Viet Nam.jpg', 'Làng mây tre đan Phú Vinh, Chương Mỹ', 'tại làng'],
  ['hathai', 'Hanoi-Atelier de peinture sur laque (3).jpg', 'Xưởng vẽ tranh sơn mài ở Hà Nội', 'minh họa nghề'],
  ['hathai', 'Hanoi-Atelier de peinture sur laque (4).jpg', 'Vẽ tranh sơn mài trong xưởng ở Hà Nội', 'minh họa nghề'],
  ['chuyenmy', 'Hanoi-Application de nacre sur la laque (4).jpg', 'Vỏ trai, xà cừ: nguyên liệu của nghề khảm (xưởng ở Hà Nội)', 'minh họa nghề'],
  ['sondong', 'Tây Phương Pagoda - 06.jpg', 'Tượng gỗ ở chùa Tây Phương (Thạch Thất), vùng có truyền thống tạc tượng', 'minh họa nghề'],
  ['chuong', 'Conical hat, Viet, Thanh Oai, Hanoi, 1999, palm leaves with bamboo frame - Vietnamese Women\'s Museum - Hanoi, Vietnam - DSC03996.JPG', 'Chiếc nón lá làm ở Thanh Oai, Hà Nội (hiện vật Bảo tàng Phụ nữ Việt Nam)', 'minh họa nghề'],
  ['kieuky', 'Boy Buddha statue, Restored Le dynasty, 17th-18th century, crimson and gilded wood - National Museum of Vietnamese History - Hanoi, Vietnam - DSC05664.JPG', 'Tượng gỗ sơn son thếp vàng (hiện vật Bảo tàng Lịch sử Quốc gia): nơi dùng vàng quỳ của nghề dát vàng', 'minh họa nghề'],
];

const titles = PICKS.map(p => 'File:' + p[1]);
const meta = {};
for (let i = 0; i < titles.length; i += 10) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  Object.entries({ action: 'query', format: 'json', titles: titles.slice(i, i + 10).join('|'), prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: 960 }).forEach(([k, v]) => u.searchParams.set(k, v));
  let j; for (let t = 0; t < 6; t++) { const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.status === 429) { await sleep(4000 * (t + 1)); continue; } j = await r.json(); break; }
  const norm = Object.fromEntries((j.query.normalized || []).map(n => [n.to, n.from]));
  for (const p of Object.values(j.query.pages)) meta[p.title] = p;
  await sleep(1200);
}

fs.mkdirSync(path.join(root, 'public/img'), { recursive: true });
const out = {}; const counter = {};
for (const [vid, file, caption, kind] of PICKS) {
  const p = meta['File:' + file] || Object.values(meta).find(x => x.title.replace(/_/g, ' ') === 'File:' + file.replace(/_/g, ' '));
  const ii = p?.imageinfo?.[0];
  if (!ii) { console.error('KHÔNG THẤY', file); continue; }
  const n = counter[vid] = (counter[vid] || 0) + 1;
  const name = `${vid}-${n}.jpg`;
  const dest = path.join(root, 'public/img', name);
  if (!fs.existsSync(dest) && !fs.existsSync(dest.replace('.jpg', '.webp'))) {
    let buf;
    for (let t = 0; t < 6; t++) {
      const r = await fetch(ii.thumburl, { headers: { 'User-Agent': UA } });
      if (r.status === 429) { await sleep(5000 * (t + 1)); continue; }
      if (!r.ok) { console.error('LỖI', r.status, file); break; }
      buf = Buffer.from(await r.arrayBuffer()); break;
    }
    if (!buf) continue;
    fs.writeFileSync(dest, buf); await sleep(2500);
  }
  const m = ii.extmetadata || {};
  (out[vid] ||= []).push({
    src: '/img/' + name.replace('.jpg', '.webp'), w: ii.thumbwidth, h: ii.thumbheight, caption, kind,
    author: strip(m.Artist?.value).slice(0, 80) || 'Không rõ', license: strip(m.LicenseShortName?.value),
    licenseUrl: strip(m.LicenseUrl?.value) || '', page: ii.descriptionurl, file,
  });
  console.log(name.padEnd(18), (fs.statSync(fs.existsSync(dest) ? dest : dest.replace('.jpg', '.webp')).size / 1024).toFixed(0).padStart(4), 'KB', strip(m.LicenseShortName?.value), '|', strip(m.Artist?.value).slice(0, 40));
}
fs.writeFileSync(path.join(root, 'public/data/photos.json'), JSON.stringify(out));
console.log('\nĐã ghi public/data/photos.json cho', Object.keys(out).length, 'làng');
