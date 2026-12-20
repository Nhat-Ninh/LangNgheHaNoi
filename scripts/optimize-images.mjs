// Nén ảnh tải về sang WebP (rộng tối đa 900px) để trang nhẹ. Chạy: node scripts/optimize-images.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'public/img');
const photos = JSON.parse(fs.readFileSync(path.join(root, 'public/data/photos.json'), 'utf8'));
let before = 0, after = 0;
for (const list of Object.values(photos)) for (const p of list) {
  const out = path.join(dir, path.basename(p.src));
  const jpg = out.replace(/\.webp$/, '.jpg');
  if (fs.existsSync(jpg)) {
    before += fs.statSync(jpg).size;
    await sharp(fs.readFileSync(jpg)).rotate().resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true }).webp({ quality: 70, effort: 5 }).toFile(out);
    fs.unlinkSync(jpg);
  }
  const m = await sharp(fs.readFileSync(out)).metadata();
  p.w = m.width; p.h = m.height; after += fs.statSync(out).size;
}
fs.writeFileSync(path.join(root, 'public/data/photos.json'), JSON.stringify(photos));
console.log(`Trước: ${(before / 1024).toFixed(0)} KB  Sau: ${(after / 1024).toFixed(0)} KB`);
