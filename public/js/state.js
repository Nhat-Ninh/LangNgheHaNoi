// Trạng thái dùng chung và truy cập dữ liệu làng nghề, bản dịch, điểm xuất phát.
import { hav, km as fmtKm } from './util.js';

export const STARTS = [['Hồ Hoàn Kiếm (phố cổ)', 21.0287, 105.8523], ['ĐH Công nghiệp Hà Nội (Bắc Từ Liêm)', 21.0537, 105.7351], ['Lăng Chủ tịch Hồ Chí Minh', 21.0368, 105.8346], ['Bến xe Mỹ Đình', 21.0285, 105.7781], ['Sân bay Nội Bài', 21.2187, 105.8042]];
export const LANGS = { vi: 'Tiếng Việt', en: 'English', ko: '한국어', ja: '日本語', fr: 'Français', zh: '中文' };
export const NEEDS = [['kid', 'Có trẻ nhỏ', ['hathai', 'thachxa', 'battrang', 'chuong', 'changson']], ['half', 'Nửa ngày', ['battrang', 'vanphuc', 'kieuky', 'dasy', 'hathai']], ['gift', 'Mua quà', ['battrang', 'vanphuc', 'chuyenmy', 'quangphucau', 'phuvinh']], ['photo', 'Chụp ảnh đẹp', ['quangphucau', 'vanphuc', 'chuong', 'battrang', 'sondong']]];

export const S = {
  villages: [], byId: {}, products: [], workshops: {}, photos: {}, refs: { design: [] },
  config: {}, user: null, biz: {}, ratings: {}, events: [], interests: new Set(), stamps: {}, dbOk: true,
  lang: localStorage.getItem('lk-lang') || 'vi', dict: null,
  start: JSON.parse(localStorage.getItem('lk-start') || 'null') || { name: STARTS[0][0], lat: STARTS[0][1], lng: STARTS[0][2], gps: false },
};

const dictCache = {};
export async function loadDict(l) {
  if (!dictCache[l]) dictCache[l] = await fetch(`/i18n/${l}.json`).then(r => r.json());
  return dictCache[l];
}
export const t = (k, fb, vars) => {
  let s = S.dict?.ui?.[k] ?? fb ?? k;
  if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace(`{${a}}`, b);
  return s;
};
export const story = id => S.dict?.story?.[id] || '';
export const craftName = v => S.dict?.craft?.[v.id] || v.craft;
export const startName = n => S.dict?.snm?.[n] || n;
export const wsName = (vid, i, fb) => (S.lang !== 'vi' && S.dict?.ws?.[vid]?.[i]) || fb;

export const startPt = () => [S.start.lat, S.start.lng];
export const roadKm = v => hav(startPt(), [v.lat, v.lng]) * 1.3;
export const driveMin = k => Math.max(10, Math.round((k / 30) * 60 / 5) * 5);
export const sortedByDist = () => [...S.villages].sort((a, b) => roadKm(a) - roadKm(b));
// Vị trí GPS chỉ giữ trong phiên, không lưu lại; điểm xuất phát có sẵn thì nhớ cho lần sau.
export const setStart = s => {
  S.start = s;
  if (!s.gps) localStorage.setItem('lk-start', JSON.stringify(s));
  document.dispatchEvent(new CustomEvent('startchange'));
};

/** Buổi trải nghiệm đang hiệu lực: bản quản trị sửa đè, không thì mặc định. */
export const workshopsOf = vid => {
  const b = S.biz[vid];
  if (Array.isArray(b?.workshops)) return b.workshops.filter(w => w.active !== false);
  return (S.workshops[vid] || []).map((w, i) => ({ ...w, active: true, _i: i }));
};
export const profileOf = vid => S.biz[vid]?.profile || null;
export const productsOf = vid => {
  const b = S.biz[vid];
  if (Array.isArray(b?.products)) return b.products;
  return (S.products.find(g => g.villageId === vid)?.products || []);
};
export const coverOf = v => profileOf(v.id)?.img || S.photos[v.id]?.[0] || null;
export const fromPrice = vid => { const p = workshopsOf(vid).map(w => +w.price).filter(x => x > 0); return p.length ? Math.min(...p) : 0; };
export { fmtKm };
/** Ảnh nhỏ của làng (ảnh thật nếu có, tranh minh họa nếu chưa có ảnh). */
import { art } from './art.js';
export const thumb = (v, cls = '', w = 160, h = 120) => { const c = coverOf(v); return c ? `<img class="${cls}" src="${c.src || c}" alt="" loading="lazy" decoding="async" width="${w}" height="${h}">` : art(v.id, cls); };
