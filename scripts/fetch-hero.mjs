// Tải bản độ phân giải cao của ảnh nền đầu trang (Wikimedia Commons) → public/img/hero.webp. Chạy: node scripts/fetch-hero.mjs
import fs from 'node:fs'; import sharp from 'sharp';
const FILE = 'Drying incense 12.jpg', UA = 'LangNgheHaNoi-build/1.0 (student project)';
const u = new URL('https://commons.wikimedia.org/w/api.php');
Object.entries({ action: 'query', format: 'json', titles: 'File:' + FILE, prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: 1920 }).forEach(([k, v]) => u.searchParams.set(k, v));
const j = await (await fetch(u, { headers: { 'User-Agent': UA } })).json(); const ii = Object.values(j.query.pages)[0].imageinfo[0], m = ii.extmetadata;
const buf = Buffer.from(await (await fetch(ii.thumburl, { headers: { 'User-Agent': UA } })).arrayBuffer());
await sharp(buf).rotate().resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 64, effort: 5 }).toFile('public/img/hero.webp');
const strip = s => String(s || '').replace(/<[^>]+>/g, '').trim();
fs.writeFileSync('public/data/hero.json', JSON.stringify({ src: '/img/hero.webp', author: strip(m.Artist?.value), license: strip(m.LicenseShortName?.value), page: ii.descriptionurl, caption: 'Phơi hương ở làng Quảng Phú Cầu' }));
console.log(fs.statSync('public/img/hero.webp').size / 1024 | 0, 'KB', ii.thumbwidth, ii.thumbheight, strip(m.Artist?.value), strip(m.LicenseShortName?.value));
