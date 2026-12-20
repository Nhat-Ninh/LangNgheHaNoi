// Quản trị: người dùng, toàn bộ lịch đặt, đánh giá/câu hỏi, sự kiện, hồ sơ-giá-sản phẩm từng làng, mã QR hộ chiếu.
import { q, MS, DAY } from './db.js';
import { on } from './router.js';
import { kb, bizMap } from './kb.js';
import { stampCode, hashPassword } from './crypto.js';
import { HttpError, str, int, ymd, image, vnToday } from './http.js';

const A = { auth: 'admin' };
const origin = req => `${(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers['x-forwarded-host'] || req.headers.host}`;
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

on('GET', '/admin/overview', async ctx => {
  const t = vnToday(), d14 = addDays(t, -13);
  const [users, byStatus, viewsV, viewsD, interests, bkV, ahead, latest, newest] = await Promise.all([
    q('SELECT count(*)::int AS n FROM users'),
    q(`SELECT status, count(*)::int AS n, COALESCE(sum(guests),0)::int AS g FROM bookings GROUP BY status`),
    q(`SELECT village_id, sum(n)::int AS n FROM views WHERE day >= $1::date GROUP BY village_id`, [d14]),
    q(`SELECT ${DAY('day')} AS d, sum(n)::int AS n FROM views WHERE day >= $1::date GROUP BY day ORDER BY day`, [d14]),
    q('SELECT village_id, count(*)::int AS n FROM interests GROUP BY village_id'),
    q(`SELECT village_id, count(*)::int AS n, COALESCE(sum(guests) FILTER (WHERE status = 'confirmed'),0)::int AS g FROM bookings GROUP BY village_id`),
    q(`SELECT ${DAY('date')} AS d, sum(guests)::int AS g FROM bookings WHERE date BETWEEN $1::date AND $2::date AND status IN ('pending','confirmed') GROUP BY date ORDER BY date`, [t, addDays(t, 13)]),
    q(`SELECT b.id, b.village_id AS village, b.workshop_name AS wname, ${DAY('b.date')} AS date, b.slot, b.guests, b.name, b.status, ${MS('b.created_at')} AS at FROM bookings b ORDER BY b.id DESC LIMIT 6`),
    q(`SELECT id, name, username, ${MS('created_at')} AS since FROM users ORDER BY id DESC LIMIT 6`),
  ]);
  return {
    users: users[0].n, byStatus: Object.fromEntries(byStatus.map(r => [r.status, { n: r.n, g: r.g }])),
    viewsByVillage: Object.fromEntries(viewsV.map(r => [r.village_id, r.n])), viewsByDay: viewsD,
    interests: Object.fromEntries(interests.map(r => [r.village_id, r.n])),
    bookingsByVillage: Object.fromEntries(bkV.map(r => [r.village_id, { n: r.n, g: r.g }])), ahead, latest, newest,
    env: { db: true, ai: !!process.env.GEMINI_API_KEY, maps: !!process.env.GOOGLE_MAPS_API_KEY, google: !!process.env.GOOGLE_CLIENT_ID, adminPwFromEnv: !!process.env.ADMIN_PASSWORD },
  };
}, A);

/* ----- Người dùng ----- */
on('GET', '/admin/users', async () => ({
  users: await q(`SELECT u.id, u.username, u.email, u.name, u.role, u.picture, (u.google_sub IS NOT NULL) AS google, ${MS('u.created_at')} AS since, ${MS('u.last_login')} AS last,
    (SELECT count(*)::int FROM bookings b WHERE b.user_id = u.id) AS bookings, (SELECT count(*)::int FROM stamps s WHERE s.user_id = u.id) AS stamps
    FROM users u ORDER BY u.id DESC LIMIT 500`),
}), A);

const adminCount = async () => (await q(`SELECT count(*)::int AS n FROM users WHERE role = 'admin'`))[0].n;

on('PATCH', '/admin/users/:id', async ctx => {
  const id = int(ctx.params.id, 1, 2e9, 'Mã người dùng'), b = ctx.body;
  const cur = (await q('SELECT id, role FROM users WHERE id = $1', [id]))[0];
  if (!cur) throw new HttpError(404, 'Không có người dùng này');
  if (b.role !== undefined) {
    if (!['user', 'admin'].includes(b.role)) throw new HttpError(400, 'Vai trò không hợp lệ');
    if (cur.role === 'admin' && b.role !== 'admin' && await adminCount() <= 1) throw new HttpError(400, 'Phải còn ít nhất một quản trị viên');
    await q('UPDATE users SET role = $2 WHERE id = $1', [id, b.role]);
  }
  if (b.name !== undefined) await q('UPDATE users SET name = $2 WHERE id = $1', [id, str(b.name, 2, 60, 'Họ tên')]);
  if (b.password) await q('UPDATE users SET pass_hash = $2 WHERE id = $1', [id, await hashPassword(str(b.password, 6, 100, 'Mật khẩu mới'))]);
  return { ok: true };
}, A);

on('DELETE', '/admin/users/:id', async ctx => {
  const id = int(ctx.params.id, 1, 2e9, 'Mã người dùng');
  if (id === ctx.user.id) throw new HttpError(400, 'Bạn không thể xóa chính mình');
  const cur = (await q('SELECT role FROM users WHERE id = $1', [id]))[0];
  if (cur?.role === 'admin' && await adminCount() <= 1) throw new HttpError(400, 'Phải còn ít nhất một quản trị viên');
  await q('DELETE FROM users WHERE id = $1', [id]);
  return { ok: true };
}, A);

/* ----- Lịch đặt của mọi khách ----- */
on('GET', '/admin/bookings', async ctx => {
  const st = ctx.query.status, vil = ctx.query.village;
  const rows = await q(`SELECT b.id, b.village_id AS village, b.workshop_id AS workshop, b.workshop_name AS wname, b.price, ${DAY('b.date')} AS date, b.slot, b.guests, b.name, b.phone, b.note,
      b.status, b.reply, ${MS('b.created_at')} AS at, b.user_id AS uid, u.username, u.email
    FROM bookings b JOIN users u ON u.id = b.user_id
    WHERE ($1::text IS NULL OR b.status = $1) AND ($2::text IS NULL OR b.village_id = $2)
    ORDER BY (b.status = 'pending') DESC, b.date, b.slot LIMIT 600`, [st || null, vil || null]);
  return { bookings: rows };
}, A);

on('PATCH', '/admin/bookings/:id', async ctx => {
  const id = int(ctx.params.id, 1, 2e9, 'Mã đặt lịch'), b = ctx.body;
  if (!['pending', 'confirmed', 'rejected', 'cancelled'].includes(b.status)) throw new HttpError(400, 'Trạng thái không hợp lệ');
  const rows = await q(`UPDATE bookings SET status = $2, reply = $3, updated_at = now() WHERE id = $1 RETURNING id`, [id, b.status, String(b.reply || '').trim().slice(0, 200)]);
  if (!rows.length) throw new HttpError(404, 'Không có lịch đặt này');
  return { ok: true };
}, A);

on('DELETE', '/admin/bookings/:id', async ctx => {
  await q('DELETE FROM bookings WHERE id = $1', [int(ctx.params.id, 1, 2e9, 'Mã đặt lịch')]);
  return { ok: true };
}, A);

/* ----- Câu hỏi và đánh giá cần phản hồi ----- */
on('GET', '/admin/inbox', async ctx => {
  const vil = ctx.query.village || null;
  const [questions, reviews] = await Promise.all([
    q(`SELECT x.id, x.village_id AS village, x.text, x.answer, ${MS('x.created_at')} AS at, u.name FROM questions x JOIN users u ON u.id = x.user_id WHERE ($1::text IS NULL OR x.village_id = $1) ORDER BY (x.answer = '') DESC, x.id DESC LIMIT 200`, [vil]),
    q(`SELECT r.id, r.village_id AS village, r.stars, r.text, r.reply, ${MS('r.created_at')} AS at, u.name FROM reviews r JOIN users u ON u.id = r.user_id WHERE ($1::text IS NULL OR r.village_id = $1) ORDER BY (r.reply = '') DESC, r.id DESC LIMIT 200`, [vil]),
  ]);
  return { questions, reviews };
}, A);

on('PATCH', '/admin/questions/:id', async ctx => {
  await q('UPDATE questions SET answer = $2 WHERE id = $1', [int(ctx.params.id, 1, 2e9, 'Câu hỏi'), str(ctx.body.answer, 1, 500, 'Câu trả lời')]);
  return { ok: true };
}, A);
on('DELETE', '/admin/questions/:id', async ctx => { await q('DELETE FROM questions WHERE id = $1', [int(ctx.params.id, 1, 2e9, 'Câu hỏi')]); return { ok: true }; }, A);
on('PATCH', '/admin/reviews/:id', async ctx => {
  await q('UPDATE reviews SET reply = $2 WHERE id = $1', [int(ctx.params.id, 1, 2e9, 'Đánh giá'), str(ctx.body.reply, 1, 500, 'Phản hồi')]);
  return { ok: true };
}, A);
on('DELETE', '/admin/reviews/:id', async ctx => { await q('DELETE FROM reviews WHERE id = $1', [int(ctx.params.id, 1, 2e9, 'Đánh giá')]); return { ok: true }; }, A);

/* ----- Sự kiện ----- */
on('POST', '/admin/events', async ctx => {
  const K = await kb(origin(ctx.req)), b = ctx.body;
  if (!K.byId[b.village]) throw new HttpError(400, 'Chọn làng cho sự kiện');
  const time = String(b.time || '').trim();
  if (time && !/^\d{2}:\d{2}$/.test(time)) throw new HttpError(400, 'Giờ không hợp lệ');
  const r = await q('INSERT INTO events (village_id, title, date, time, description, created_by) VALUES ($1,$2,$3::date,$4,$5,$6) RETURNING id',
    [b.village, str(b.title, 2, 100, 'Tên sự kiện'), ymd(b.date), time, String(b.desc || '').trim().slice(0, 500), ctx.user.id]);
  return { id: r[0].id };
}, A);
on('DELETE', '/admin/events/:id', async ctx => { await q('DELETE FROM events WHERE id = $1', [int(ctx.params.id, 1, 2e9, 'Sự kiện')]); return { ok: true }; }, A);

/* ----- Hồ sơ, giá, sản phẩm của từng làng (ghi đè dữ liệu mặc định) ----- */
const cleanWorkshop = (w, i) => ({
  id: str(w.id || `w${Date.now().toString(36)}${i}`, 1, 60, 'Mã buổi'), name: str(w.name, 2, 100, 'Tên buổi trải nghiệm'), desc: String(w.desc || '').trim().slice(0, 600),
  duration: int(w.duration ?? 60, 15, 600, 'Thời lượng'), price: int(w.price ?? 0, 0, 100_000_000, 'Giá'), capacity: int(w.capacity ?? 10, 1, 500, 'Số khách tối đa'),
  slots: str(w.slots || '08:30', 1, 80, 'Khung giờ'), active: w.active !== false, est: !!w.est, src: String(w.src || '').slice(0, 120),
});
const cleanProduct = (p, i) => ({
  id: str(p.id || `p${Date.now().toString(36)}${i}`, 1, 60, 'Mã sản phẩm'), name: str(p.name, 1, 100, 'Tên sản phẩm'), price: String(p.price || '').trim().slice(0, 120),
  desc: String(p.desc || '').trim().slice(0, 600), img: image(p.img), category: String(p.category || '').slice(0, 60), material: String(p.material || '').slice(0, 200),
  technique: String(p.technique || '').slice(0, 300), care: String(p.care || '').slice(0, 300), giftFit: String(p.giftFit || '').slice(0, 200), priceSource: /^https:\/\//.test(p.priceSource || '') ? String(p.priceSource).slice(0, 300) : '',
});

on('PUT', '/admin/biz/:village', async ctx => {
  const K = await kb(origin(ctx.req));
  if (!K.byId[ctx.params.village]) throw new HttpError(404, 'Không có làng này');
  const cur = (await bizMap())[ctx.params.village] || {}, b = ctx.body, next = { ...cur };
  if (b.profile) {
    const p = b.profile;
    next.profile = { name: str(p.name, 2, 80, 'Tên cơ sở'), phone: String(p.phone || '').trim().slice(0, 20), address: String(p.address || '').trim().slice(0, 120), story: String(p.story || '').trim().slice(0, 1500), img: image(p.img, 320_000) };
  }
  if (b.workshops) { if (!Array.isArray(b.workshops) || b.workshops.length > 12) throw new HttpError(400, 'Tối đa 12 buổi trải nghiệm'); next.workshops = b.workshops.map(cleanWorkshop); }
  if (b.products) { if (!Array.isArray(b.products) || b.products.length > 30) throw new HttpError(400, 'Tối đa 30 sản phẩm'); next.products = b.products.map(cleanProduct); }
  await q(`INSERT INTO biz (village_id, data, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (village_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [ctx.params.village, JSON.stringify(next)]);
  return { biz: next };
}, A);

on('DELETE', '/admin/biz/:village', async ctx => { await q('DELETE FROM biz WHERE village_id = $1', [ctx.params.village]); return { ok: true }; }, A);

/* ----- Mã QR hộ chiếu ----- */
on('GET', '/admin/qr', async ctx => {
  const K = await kb(origin(ctx.req));
  return { codes: K.villages.map(v => ({ village: v.id, code: stampCode(v.id), payload: `LANGKE|${v.id}|${stampCode(v.id)}` })) };
}, A);
