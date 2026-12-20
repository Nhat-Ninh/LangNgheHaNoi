// Dữ liệu làng nghề dùng phía máy chủ (kiểm tra đặt lịch, ngữ cảnh cho Gemini). Nguồn duy nhất: public/data/*.json
import fs from 'node:fs';
import path from 'node:path';
import { q } from './db.js';

let cache;
function readLocal(name) {
  const tries = [path.join(process.cwd(), 'public', 'data', name), path.join(process.cwd(), '..', 'public', 'data', name)];
  for (const f of tries) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* thử đường khác */ } }
  return null;
}

export async function kb(origin) {
  if (cache) return cache;
  let villages = readLocal('villages.json'), products = readLocal('products.json'), workshops = readLocal('workshops.json');
  if (!villages && origin) { // Dự phòng: lấy file tĩnh chính trang này
    const get = n => fetch(`${origin}/data/${n}`).then(r => r.json());
    [villages, products, workshops] = await Promise.all([get('villages.json'), get('products.json'), get('workshops.json')]);
  }
  if (!villages) throw new Error('Không đọc được dữ liệu làng nghề');
  cache = { villages, byId: Object.fromEntries(villages.map(v => [v.id, v])), products, workshops };
  return cache;
}

/** Buổi trải nghiệm đang hiệu lực: cơ sở/quản trị sửa đè thì dùng bản đã sửa, không thì dùng mặc định. */
export function workshopsOf(K, villageId, biz) {
  if (Array.isArray(biz?.workshops)) return biz.workshops;
  return (K.workshops[villageId] || []).map(w => ({ ...w, active: true }));
}

export async function bizMap() {
  const rows = await q('SELECT village_id, data FROM biz');
  return Object.fromEntries(rows.map(r => [r.village_id, typeof r.data === 'string' ? JSON.parse(r.data) : r.data]));
}

export const hav = (a, b) => {
  const R = 6371, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dg = (b[1] - a[1]) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dg / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
