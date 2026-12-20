// Mật khẩu (scrypt), phiên đăng nhập (JWT HS256 tự ký) và mã đóng dấu hộ chiếu. Chỉ dùng module có sẵn của Node.
import crypto from 'node:crypto';

const b64u = b => Buffer.from(b).toString('base64url');
const unb64u = s => Buffer.from(s, 'base64url');

/** Khóa ký phiên. Nên đặt SESSION_SECRET; nếu chưa đặt thì suy ra từ chuỗi kết nối DB (vẫn bí mật). */
let _secret;
export function secret() {
  if (_secret) return _secret;
  const s = process.env.SESSION_SECRET
    || (process.env.DATABASE_URL || process.env.POSTGRES_URL ? crypto.createHash('sha256').update('langnghe|' + (process.env.DATABASE_URL || process.env.POSTGRES_URL)).digest('hex') : '')
    || 'dev-only-secret-change-me';
  return (_secret = s);
}

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await new Promise((ok, no) => crypto.scrypt(pw, salt, 32, (e, k) => (e ? no(e) : ok(k))));
  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(pw, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, s, k] = stored.split('$');
  const key = await new Promise((ok, no) => crypto.scrypt(pw, unb64u(s), 32, (e, d) => (e ? no(e) : ok(d))));
  const want = unb64u(k);
  return want.length === key.length && crypto.timingSafeEqual(want, key);
}

export function signToken(payload, ttlSec = 60 * 60 * 24 * 30) {
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  const sig = crypto.createHmac('sha256', secret()).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

export function verifyToken(token) {
  try {
    const [h, b, s] = String(token || '').split('.');
    if (!h || !b || !s) return null;
    const good = crypto.createHmac('sha256', secret()).update(`${h}.${b}`).digest();
    const got = unb64u(s);
    if (good.length !== got.length || !crypto.timingSafeEqual(good, got)) return null;
    const p = JSON.parse(unb64u(b).toString());
    return p.exp > Date.now() / 1000 ? p : null;
  } catch { return null; }
}

/** Mã in dưới QR của từng làng. Ví dụ: LK-BATT-7K2M. Chỉ máy chủ tính được nên khách không đoán được. */
export function stampCode(villageId) {
  const h = crypto.createHmac('sha256', secret()).update('stamp|' + villageId).digest();
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let t = ''; for (let i = 0; i < 4; i++) t += A[h[i] % A.length];
  return `LK-${villageId.slice(0, 4).toUpperCase()}-${t}`;
}
