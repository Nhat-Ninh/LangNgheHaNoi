// Tiện ích HTTP dùng chung cho hàm serverless (không phụ thuộc helper riêng của Vercel để chạy được cả khi thử trên máy).
export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export async function readJson(req, limit = 700_000) {
  let raw = req.body;
  if (raw === undefined || raw === null) {
    const chunks = []; let n = 0;
    for await (const c of req) { n += c.length; if (n > limit) throw new HttpError(413, 'Dữ liệu gửi lên quá lớn'); chunks.push(c); }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(raw)) raw = raw.toString('utf8');
  if (typeof raw === 'string') {
    if (!raw.trim()) return {};
    try { return JSON.parse(raw); } catch { throw new HttpError(400, 'Dữ liệu gửi lên không đúng định dạng JSON'); }
  }
  return raw && typeof raw === 'object' ? raw : {};
}

export function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('='); if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export const isHttps = req => (req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';

export function cookie(req, name, value, maxAgeSec) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${isHttps(req) ? '; Secure' : ''}`;
}

export const clientIp = req => (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').toString().split(',')[0].trim();

/** Giới hạn tần suất theo bộ nhớ của từng instance (đủ để chặn dò mật khẩu và spam đơn giản). */
const hits = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) { hits.set(key, arr); return false; }
  arr.push(now); hits.set(key, arr);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
  return true;
}

/** Chặn yêu cầu ghi từ trang khác (bổ sung cho cookie SameSite=Lax). */
export function sameOriginOnly(req) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
  const o = req.headers.origin; if (!o) return;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  let oh = ''; try { oh = new URL(o).host; } catch { /* bỏ qua */ }
  if (oh !== host) throw new HttpError(403, 'Yêu cầu không đến từ trang này');
}

// --- Kiểm tra dữ liệu đầu vào ---
export const str = (v, min, max, label) => {
  const s = String(v ?? '').trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  if (s.length < min) throw new HttpError(400, min <= 1 ? `Hãy nhập ${label}` : `${label} cần ít nhất ${min} ký tự`);
  if (s.length > max) throw new HttpError(400, `${label} tối đa ${max} ký tự`);
  return s;
};
export const int = (v, min, max, label) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${label} phải là số nguyên từ ${min} đến ${max}`);
  return n;
};
export const ymd = (v, label = 'Ngày') => {
  const s = String(v || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s + 'T00:00:00Z'))) throw new HttpError(400, `${label} không hợp lệ`);
  return s;
};
/** Ảnh gửi lên từ trình duyệt đã được nén sẵn thành data URL; chỉ nhận JPEG/WebP/PNG và giới hạn dung lượng. */
export const image = (v, maxBytes = 260_000) => {
  if (!v) return '';
  const s = String(v);
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) throw new HttpError(400, 'Ảnh phải là JPEG, PNG hoặc WebP');
  if (s.length > maxBytes * 1.37) throw new HttpError(413, 'Ảnh quá lớn, hãy chọn ảnh nhỏ hơn');
  return s;
};
export const vnToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
