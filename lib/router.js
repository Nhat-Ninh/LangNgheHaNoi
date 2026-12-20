// Bộ định tuyến nhỏ cho một hàm serverless duy nhất (gói Hobby của Vercel giới hạn 12 hàm).
import { q, MS } from './db.js';
import { verifyToken } from './crypto.js';
import { HttpError, parseCookies } from './http.js';

export const routes = [];

/** on('GET', '/bookings/:id', handler, { auth: true | 'admin' }) */
export function on(method, pattern, fn, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:([a-z]+)/gi, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ method, re, keys, fn, opts });
}

export function match(method, pathname) {
  let pathMatched = false;
  for (const r of routes) {
    const m = r.re.exec(pathname);
    if (!m) continue;
    pathMatched = true;
    if (r.method !== method) continue;
    const params = {}; r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    return { route: r, params };
  }
  return { route: null, pathMatched };
}

export const publicUser = u => u && ({
  id: u.id, username: u.username, name: u.name, email: u.email, role: u.role, picture: u.picture || '',
  hasPassword: !!u.has_password, since: u.since,
});

export async function currentUser(req) {
  const t = parseCookies(req).lk;
  const p = t && verifyToken(t);
  if (!p?.uid) return null;
  const rows = await q(`SELECT id, username, email, name, role, picture, (pass_hash IS NOT NULL) AS has_password, ${MS('created_at')} AS since FROM users WHERE id = $1`, [p.uid]);
  return rows[0] || null;
}

export function need(ctx, role) {
  if (!ctx.user) throw new HttpError(401, 'Hãy đăng nhập để tiếp tục', { code: 'login' });
  if (role === 'admin' && ctx.user.role !== 'admin') throw new HttpError(403, 'Chỉ quản trị viên được thực hiện thao tác này');
}
