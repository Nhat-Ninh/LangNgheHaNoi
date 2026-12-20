// Đăng ký, đăng nhập (form hoặc Google), đăng xuất, đổi mật khẩu, hồ sơ.
import { q } from './db.js';
import { on, publicUser, need } from './router.js';
import { hashPassword, verifyPassword, signToken } from './crypto.js';
import { HttpError, cookie, clientIp, rateLimit, str } from './http.js';

const MAX_AGE = 60 * 60 * 24 * 30;
const USER_COLS = `id, username, email, name, role, picture, (pass_hash IS NOT NULL) AS has_password`;

function startSession(ctx, u) {
  ctx.setCookie = cookie(ctx.req, 'lk', signToken({ uid: u.id }, MAX_AGE), MAX_AGE);
  return { user: publicUser(u) };
}

const uniqueMsg = e => {
  if (e?.code !== '23505') return null;
  return /email/.test(e.constraint || e.detail || e.message) ? 'Email này đã được dùng' : 'Tên đăng nhập này đã có người dùng';
};

on('POST', '/auth/register', async ctx => {
  if (!rateLimit('reg|' + clientIp(ctx.req), 10, 3600e3)) throw new HttpError(429, 'Bạn đăng ký quá nhiều lần, hãy thử lại sau');
  const b = ctx.body;
  const name = str(b.name, 2, 60, 'Họ tên');
  const username = str(b.username, 3, 30, 'Tên đăng nhập').toLowerCase();
  if (!/^[a-z0-9_.-]+$/.test(username)) throw new HttpError(400, 'Tên đăng nhập chỉ gồm chữ không dấu, số và các ký tự _ . -');
  const email = b.email ? str(b.email, 5, 120, 'Email').toLowerCase() : null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email chưa đúng định dạng');
  const pw = str(b.password, 6, 100, 'Mật khẩu');
  try {
    const rows = await q(`INSERT INTO users (username, email, name, pass_hash, last_login) VALUES ($1,$2,$3,$4, now()) RETURNING ${USER_COLS}`,
      [username, email, name, await hashPassword(pw)]);
    return startSession(ctx, rows[0]);
  } catch (e) { throw uniqueMsg(e) ? new HttpError(409, uniqueMsg(e)) : e; }
});

on('POST', '/auth/login', async ctx => {
  const id = str(ctx.body.username, 1, 120, 'Tên đăng nhập hoặc email').toLowerCase();
  const pw = String(ctx.body.password ?? '');
  if (!rateLimit(`login|${clientIp(ctx.req)}|${id}`, 8, 600e3)) throw new HttpError(429, 'Bạn nhập sai quá nhiều lần, hãy thử lại sau 10 phút');
  const rows = await q(`SELECT ${USER_COLS}, pass_hash FROM users WHERE username = $1 OR email = $1`, [id]);
  const u = rows[0];
  const ok = u && await verifyPassword(pw, u.pass_hash);
  if (!ok) throw new HttpError(401, 'Sai tên đăng nhập hoặc mật khẩu');
  await q('UPDATE users SET last_login = now() WHERE id = $1', [u.id]);
  return startSession(ctx, u);
});

/** Đăng nhập bằng Google: trình duyệt gửi ID token (Google Identity Services), máy chủ nhờ Google xác minh. */
on('POST', '/auth/google', async ctx => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new HttpError(503, 'Chưa cấu hình GOOGLE_CLIENT_ID trên máy chủ');
  if (!rateLimit('gg|' + clientIp(ctx.req), 20, 600e3)) throw new HttpError(429, 'Thử lại sau ít phút');
  const token = str(ctx.body.credential, 20, 4000, 'Mã Google');
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token));
  const g = await r.json().catch(() => ({}));
  if (!r.ok || g.aud !== clientId || !/accounts\.google\.com$/.test(g.iss || '') || String(g.email_verified) !== 'true') {
    throw new HttpError(401, 'Không xác minh được tài khoản Google');
  }
  const email = String(g.email).toLowerCase();
  let rows = await q(`SELECT ${USER_COLS} FROM users WHERE google_sub = $1 OR email = $2 ORDER BY (google_sub = $1) DESC LIMIT 1`, [g.sub, email]);
  if (rows[0]) {
    rows = await q(`UPDATE users SET google_sub = $2, picture = COALESCE(NULLIF(picture,''), $3), last_login = now() WHERE id = $1 RETURNING ${USER_COLS}`, [rows[0].id, g.sub, g.picture || '']);
  } else {
    const base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 24) || 'khach';
    for (let i = 0; i < 5 && !rows[0]; i++) {
      const uname = i ? base + Math.floor(Math.random() * 9000 + 1000) : base;
      try {
        rows = await q(`INSERT INTO users (username, email, name, google_sub, picture, last_login) VALUES ($1,$2,$3,$4,$5, now()) RETURNING ${USER_COLS}`,
          [uname, email, String(g.name || base).slice(0, 60), g.sub, g.picture || '']);
      } catch (e) { if (e?.code !== '23505') throw e; }
    }
    if (!rows[0]) throw new HttpError(500, 'Không tạo được tài khoản, hãy thử lại');
  }
  return startSession(ctx, rows[0]);
});

on('POST', '/auth/logout', async ctx => {
  ctx.setCookie = cookie(ctx.req, 'lk', '', 0);
  return { ok: true };
});

on('GET', '/auth/me', async ctx => ({ user: publicUser(ctx.user) }));

on('POST', '/auth/profile', async ctx => {
  const name = str(ctx.body.name, 2, 60, 'Họ tên');
  const rows = await q(`UPDATE users SET name = $2 WHERE id = $1 RETURNING ${USER_COLS}`, [ctx.user.id, name]);
  return { user: publicUser(rows[0]) };
}, { auth: true });

on('POST', '/auth/password', async ctx => {
  const row = (await q('SELECT pass_hash FROM users WHERE id = $1', [ctx.user.id]))[0];
  if (row?.pass_hash && !(await verifyPassword(String(ctx.body.old ?? ''), row.pass_hash))) throw new HttpError(401, 'Mật khẩu hiện tại chưa đúng');
  const pw = str(ctx.body.password, 6, 100, 'Mật khẩu mới');
  await q('UPDATE users SET pass_hash = $2 WHERE id = $1', [ctx.user.id, await hashPassword(pw)]);
  return { ok: true };
}, { auth: true });

export { need };
