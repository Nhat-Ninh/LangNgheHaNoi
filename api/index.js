// Một hàm serverless duy nhất phục vụ toàn bộ /api/* (gói Hobby của Vercel giới hạn 12 hàm).
import { send, readJson, sameOriginOnly, HttpError } from '../lib/http.js';
import { match, currentUser, need } from '../lib/router.js';
import '../lib/routes-auth.js';
import '../lib/routes-data.js';
import '../lib/routes-admin.js';
import '../lib/routes-ai.js';

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const pathname = url.pathname.replace(/^\/api/, '') || '/';
  try {
    sameOriginOnly(req);
    const { route, params, pathMatched } = match(req.method, pathname);
    if (!route) throw new HttpError(pathMatched ? 405 : 404, pathMatched ? 'Phương thức không được hỗ trợ' : 'Không có đường dẫn này');

    const ctx = { req, res, params, query: Object.fromEntries(url.searchParams), user: null, body: {}, dbError: '' };
    try { ctx.user = await currentUser(req); }
    catch (e) { ctx.dbError = e.message; if (route.opts.auth) throw e; }
    if (route.opts.auth) need(ctx, route.opts.auth);
    if (!['GET', 'HEAD', 'DELETE'].includes(req.method)) ctx.body = await readJson(req);

    const out = await route.fn(ctx);
    send(res, 200, out ?? { ok: true }, ctx.setCookie ? { 'Set-Cookie': ctx.setCookie } : {});
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message, ...(e.extra || {}) });
    console.error('[api]', req.method, pathname, e);
    send(res, 500, { error: 'Máy chủ gặp lỗi, hãy thử lại sau ít phút' });
  }
}
