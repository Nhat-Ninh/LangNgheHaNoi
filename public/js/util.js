// Tiện ích dùng chung: chọn phần tử, thoát HTML, gọi API, thông báo, hộp thoại, định dạng.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const vnd = n => (n || n === 0 ? Number(n).toLocaleString('vi-VN') + ' đ' : '');
export const km = k => (k < 10 ? k.toFixed(1).replace('.', ',') : Math.round(k)) + ' km';
export const mins = m => (m >= 60 ? Math.floor(m / 60) + ' giờ' + (m % 60 ? ' ' + (m % 60) + ' phút' : '') : m + ' phút');
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const dmy = s => (s ? s.split('-').reverse().join('/') : '');
export const when = ms => new Date(ms).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const initial = n => (String(n || '?').trim().split(/\s+/).pop()[0] || '?').toUpperCase();

/** Gọi API cùng nguồn. Lỗi ném ra Error có status, code và data. */
export async function api(path, { method = 'GET', body } = {}) {
  let r;
  try {
    r = await fetch('/api' + path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch { throw Object.assign(new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'), { status: 0 }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Có lỗi xảy ra, hãy thử lại.'), { status: r.status, code: j.code, data: j });
  return j;
}

let toastT;
export function toast(msg, bad) {
  const el = $('#toast'); el.textContent = msg; el.className = 'toast' + (bad ? ' bad' : ''); el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 4200);
}

/** Chạy tác vụ bất đồng bộ trên nút: khóa nút, hiện lỗi bằng toast. */
export async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) { toast(e.message, true); } finally { if (btn) btn.disabled = false; }
}

export function openDlg(d) { if (!d.open) d.showModal(); }
document.addEventListener('click', e => {
  const d = e.target.closest('dialog');
  if (e.target.closest('[data-close]')) d?.close();
  else if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); }
});

/** Nén ảnh trong trình duyệt thành data URL WebP/JPEG nhỏ để lưu vào CSDL. */
export function compress(file, max = 900, quality = 0.72) {
  return new Promise((ok, no) => {
    if (!file?.type?.startsWith('image/')) return no(new Error('Hãy chọn một tệp ảnh'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let out = c.toDataURL('image/webp', quality); if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', quality);
      ok(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('Không đọc được ảnh này')); };
    img.src = url;
  });
}

const loaded = {};
export const loadScript = src => (loaded[src] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Không tải được ' + src)); document.head.append(s); }));

export const hav = (a, b) => {
  const R = 6371, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dg = (b[1] - a[1]) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dg / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
export const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
/** Giấy phép ảnh: có link thì thành liên kết (CC0 không có trang riêng). */
export const lic = p => (p.licenseUrl ? `<a href="${esc(p.licenseUrl)}" target="_blank" rel="noopener">${esc(p.license)}</a>` : esc(p.license));
