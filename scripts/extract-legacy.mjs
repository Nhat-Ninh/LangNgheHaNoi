// Tách dữ liệu từ bản demo gốc (legacy/original-demo.html) thành các file JSON/JS nhẹ, tải theo nhu cầu.
// Chạy một lần: node scripts/extract-legacy.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lines = fs.readFileSync(path.join(root, 'legacy/original-demo.html'), 'utf8').split('\n');
const L = (a, b) => lines.slice(a - 1, b).join('\n');
const run = (code, ret) => new Function(`${code}\n;return {${ret}}`)();

const art = run(L(536, 596), 'ART');
const d1 = run(L(599, 602), 'V,P,PH,DREF');
const d2 = run(L(1072, 1074), 'STORY,CRAFT,WSD');
const ui = run(L(1076, 1159) + '\n' + L(1184, 1184).replace('Object.assign(UI,', 'Object.assign(UI,'), 'UI');
const snm = run(L(1176, 1182), 'SNM');
const { V, P, PH, DREF } = d1;
const { STORY, CRAFT, WSD } = d2;
const LANGS = ['vi', 'en', 'ko', 'ja', 'fr', 'zh'];

const out = (rel, data) => {
  const f = path.join(root, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data));
  console.log(rel.padEnd(34), (fs.statSync(f).size / 1024).toFixed(1) + ' KB');
};

// 1) Làng
const villages = V.map(v => ({
  id: v.id, name: v.name, craft: v.craft, craftGroup: v.craftGroup,
  oldDistrict: v.oldDistrict, newCommune: v.newCommune, newCommuneSource: v.newCommuneSource, newCommuneNote: v.newCommuneNote,
  lat: v.lat, lng: v.lng, coordNote: v.coordNote, km: v.distanceKmFromHoanKiem, founded: v.founded,
  summary: v.summary, highlights: v.highlights, bestTime: v.bestTime, recognitions: v.recognitions,
  experiences: v.experiences, sources: v.sources,
}));
out('public/data/villages.json', villages);

// 2) Sản phẩm
out('public/data/products.json', P);

// 3) Buổi trải nghiệm mặc định (không kèm chữ theo ngôn ngữ)
const workshops = {};
for (const [id, arr] of Object.entries(WSD)) {
  workshops[id] = arr.map((w, i) => ({
    id: `${id}-w${i}`, name: w.t.vi, duration: w.min, price: w.price, capacity: w.cap || 15,
    slots: '08:30, 14:00', est: !w.src, src: w.src || '',
  }));
}
out('public/data/workshops.json', workshops);

// 4) Nguồn ảnh Commons cũ (dùng làm đầu vào cho scripts/fetch-photos.mjs)
out('scripts/photos-seed.json', PH);
out('public/data/refs.json', { design: DREF });

// 5) Tranh minh họa SVG của 12 nghề (dùng cho dấu hộ chiếu, đĩa men lam, ảnh dự phòng)
out('public/js/art.js', `// Tranh vẽ tay (SVG) cho 12 nghề. Dùng cho dấu hộ chiếu, đĩa men lam và khi chưa có ảnh.\nexport const ART=${JSON.stringify(art)};\nexport const art=(id,cls='')=>\`<svg class="\${cls}" viewBox="0 0 200 160" role="img" aria-hidden="true">\${ART[id]||''}</svg>\`;\n`);

// 6) Ngôn ngữ: mỗi file chỉ chứa chữ của đúng ngôn ngữ đó
LANGS.forEach((lg, i) => {
  const o = { ui: {}, story: {}, craft: {}, ws: {}, snm: {} };
  for (const [k, arr] of Object.entries(ui.UI)) o.ui[k] = arr[i] ?? arr[0];
  for (const [id, s] of Object.entries(STORY)) o.story[id] = s[lg] || s.vi;
  for (const [id, s] of Object.entries(CRAFT)) o.craft[id] = s[lg] || s.vi;
  for (const [id, arr] of Object.entries(WSD)) o.ws[id] = arr.map(w => w.t[lg] || w.t.vi);
  for (const [k, arr] of Object.entries(snm.SNM)) o.snm[k] = arr[i] || arr[0];
  out(`public/i18n/${lg}.json`, o);
});

console.log('\nLàng:', villages.length, '| Sản phẩm:', P.reduce((s, g) => s + g.products.length, 0), '| Ảnh seed:', PH.length);
