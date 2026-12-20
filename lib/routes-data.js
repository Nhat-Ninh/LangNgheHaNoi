// Dữ liệu cho du khách đã đăng nhập: đặt lịch, đánh giá, hỏi đáp, bài chia sẻ, hộ chiếu, sự kiện.
import { q, MS, DAY } from './db.js';
import { on, publicUser } from './router.js';
import { kb, bizMap, workshopsOf } from './kb.js';
import { stampCode } from './crypto.js';
import { HttpError, clientIp, rateLimit, str, int, ymd, image, vnToday } from './http.js';

const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const origin = req => `${(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers['x-forwarded-host'] || req.headers.host}`;
const villageOf = async (ctx, id) => {
  const K = await kb(origin(ctx.req));
  const v = K.byId[String(id)];
  if (!v) throw new HttpError(404, 'Không có làng này');
  return { K, v };
};

/* ---------- Khởi tạo trang: cấu hình công khai + dữ liệu động dùng chung ---------- */
on('GET', '/bootstrap', async ctx => {
  const out = {
    config: { mapsKey: process.env.GOOGLE_MAPS_API_KEY || '', googleClientId: process.env.GOOGLE_CLIENT_ID || '', ai: !!process.env.GEMINI_API_KEY },
    user: publicUser(ctx.user), biz: {}, ratings: {}, events: [], interests: [], stamps: {}, dbOk: !ctx.dbError,
  };
  if (ctx.dbError) { out.dbError = ctx.dbError; return out; }
  try {
    const t = vnToday(), uid = ctx.user?.id ?? 0;
    const [biz, ratings, events, interests, stamps] = await Promise.all([
      bizMap(),
      q(`SELECT village_id, round(avg(stars)::numeric, 1)::float8 AS avg, count(*)::int AS n FROM reviews GROUP BY village_id`),
      q(`SELECT id, village_id AS village, title, ${DAY('date')} AS date, time, description AS "desc" FROM events WHERE date BETWEEN $1::date AND $2::date ORDER BY date, time`, [addDays(t, -40), addDays(t, 200)]),
      uid ? q('SELECT village_id FROM interests WHERE user_id = $1', [uid]) : [],
      uid ? q(`SELECT village_id, ${DAY('stamped_on')} AS d FROM stamps WHERE user_id = $1`, [uid]) : [],
    ]);
    out.biz = biz;
    out.ratings = Object.fromEntries(ratings.map(r => [r.village_id, { avg: r.avg, n: r.n }]));
    out.events = events;
    out.interests = interests.map(r => r.village_id);
    out.stamps = Object.fromEntries(stamps.map(r => [r.village_id, r.d]));
  } catch (e) { out.dbOk = false; out.dbError = e.message; }
  return out;
});

/* ---------- Chi tiết làng: đánh giá và hỏi đáp ---------- */
on('GET', '/village/:id/social', async ctx => {
  await villageOf(ctx, ctx.params.id);
  const vid = ctx.params.id, uid = ctx.user?.id ?? 0;
  const [reviews, questions] = await Promise.all([
    q(`SELECT r.id, r.stars, r.text, r.reply, ${MS('r.created_at')} AS at, u.name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.village_id = $1 ORDER BY r.id DESC LIMIT 20`, [vid]),
    q(`SELECT x.id, x.text, x.answer, ${MS('x.created_at')} AS at, u.name, (x.user_id = $2) AS mine FROM questions x JOIN users u ON u.id = x.user_id
       WHERE x.village_id = $1 AND (x.answer <> '' OR x.user_id = $2) ORDER BY x.id DESC LIMIT 8`, [vid, uid]),
  ]);
  return { reviews, questions };
});

on('POST', '/view/:id', async ctx => {
  await villageOf(ctx, ctx.params.id);
  if (rateLimit(`view|${clientIp(ctx.req)}|${ctx.params.id}`, 20, 3600e3))
    await q(`INSERT INTO views (village_id, day, n) VALUES ($1, $2::date, 1) ON CONFLICT (village_id, day) DO UPDATE SET n = views.n + 1`, [ctx.params.id, vnToday()]);
  return { ok: true };
});

on('POST', '/interest/:id', async ctx => {
  await villageOf(ctx, ctx.params.id);
  const del = await q('DELETE FROM interests WHERE user_id = $1 AND village_id = $2 RETURNING 1', [ctx.user.id, ctx.params.id]);
  if (!del.length) await q('INSERT INTO interests (user_id, village_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [ctx.user.id, ctx.params.id]);
  return { on: !del.length };
}, { auth: true });

/* ---------- Đặt lịch ---------- */
const BK_COLS = `b.id, b.village_id AS village, b.workshop_id AS workshop, b.workshop_name AS wname, b.price, ${DAY('b.date')} AS date, b.slot, b.guests,
  b.name, b.phone, b.note, b.status, b.reply, ${MS('b.created_at')} AS at, b.user_id AS uid`;

on('GET', '/availability', async ctx => {
  const w = str(ctx.query.workshop, 1, 80, 'Buổi trải nghiệm'), d = ymd(ctx.query.date);
  const rows = await q(`SELECT slot, SUM(guests)::int AS n FROM bookings WHERE workshop_id = $1 AND date = $2::date AND status IN ('pending','confirmed') GROUP BY slot`, [w, d]);
  return { booked: Object.fromEntries(rows.map(r => [r.slot, r.n])) };
});

on('POST', '/bookings', async ctx => {
  const b = ctx.body, { K, v } = await villageOf(ctx, b.village);
  if (!rateLimit('bk|' + ctx.user.id, 12, 3600e3)) throw new HttpError(429, 'Bạn đặt lịch quá nhanh, hãy thử lại sau');
  const biz = (await bizMap())[v.id];
  const w = workshopsOf(K, v.id, biz).find(x => x.id === String(b.workshop));
  if (!w || w.active === false) throw new HttpError(400, 'Buổi trải nghiệm này hiện chưa nhận đặt lịch');
  const date = ymd(b.date), today = vnToday();
  if (date < today) throw new HttpError(400, 'Hãy chọn ngày từ hôm nay trở đi');
  if (date > addDays(today, 365)) throw new HttpError(400, 'Chỉ nhận đặt lịch trong vòng một năm tới');
  const slots = String(w.slots || '08:30').split(',').map(s => s.trim()).filter(Boolean);
  const slot = String(b.slot || '');
  if (!slots.includes(slot)) throw new HttpError(400, 'Khung giờ không hợp lệ');
  const guests = int(b.guests, 1, 200, 'Số khách');
  const name = str(b.name, 2, 60, 'Họ tên'), note = String(b.note || '').trim().slice(0, 300);
  const phone = str(b.phone, 9, 16, 'Số điện thoại');
  if (!/^[0-9 +.\-]{9,16}$/.test(phone)) throw new HttpError(400, 'Số điện thoại chưa đúng định dạng');
  const open = (await q(`SELECT count(*)::int AS n FROM bookings WHERE user_id = $1 AND status = 'pending'`, [ctx.user.id]))[0].n;
  if (open >= 15) throw new HttpError(400, 'Bạn đang có quá nhiều yêu cầu chờ xác nhận');
  const cap = Math.max(1, Number(w.capacity) || 1);
  const rows = await q(`
    INSERT INTO bookings (user_id, village_id, workshop_id, workshop_name, price, date, slot, guests, name, phone, note)
    SELECT $1::int, $2::text, $3::text, $4::text, $5::int, $6::date, $7::text, $8::int, $9::text, $10::text, $11::text
    WHERE COALESCE((SELECT SUM(guests) FROM bookings WHERE workshop_id = $3::text AND date = $6::date AND slot = $7::text AND status IN ('pending','confirmed')), 0) + $8::int <= $12::int
    RETURNING id`, [ctx.user.id, v.id, w.id, String(w.name).slice(0, 120), Math.max(0, Math.round(Number(w.price) || 0)), date, slot, guests, name, phone, note, cap]);
  if (!rows.length) {
    const used = (await q(`SELECT COALESCE(SUM(guests),0)::int AS n FROM bookings WHERE workshop_id = $1 AND date = $2::date AND slot = $3 AND status IN ('pending','confirmed')`, [w.id, date, slot]))[0].n;
    throw new HttpError(409, `Khung giờ này chỉ còn ${Math.max(0, cap - used)} chỗ`, { left: Math.max(0, cap - used) });
  }
  const bk = (await q(`SELECT ${BK_COLS} FROM bookings b WHERE b.id = $1`, [rows[0].id]))[0];
  return { booking: bk };
}, { auth: true });

on('GET', '/bookings/mine', async ctx => ({
  bookings: await q(`SELECT ${BK_COLS} FROM bookings b WHERE b.user_id = $1 ORDER BY b.created_at DESC LIMIT 100`, [ctx.user.id]),
}), { auth: true });

on('POST', '/bookings/:id/cancel', async ctx => {
  const rows = await q(`UPDATE bookings SET status = 'cancelled', updated_at = now() WHERE id = $1 AND user_id = $2 AND status IN ('pending','confirmed') AND date >= $3::date RETURNING id`,
    [int(ctx.params.id, 1, 2e9, 'Mã đặt lịch'), ctx.user.id, vnToday()]);
  if (!rows.length) throw new HttpError(400, 'Không thể hủy lịch này');
  return { ok: true };
}, { auth: true });

/* ---------- Đánh giá, hỏi cơ sở ---------- */
on('POST', '/reviews', async ctx => {
  const { v } = await villageOf(ctx, ctx.body.village);
  if (!rateLimit('rv|' + ctx.user.id, 6, 3600e3)) throw new HttpError(429, 'Bạn đánh giá quá nhanh, hãy thử lại sau');
  const stars = int(ctx.body.stars, 1, 5, 'Số sao'), text = str(ctx.body.text, 2, 600, 'Nhận xét');
  const r = await q('INSERT INTO reviews (user_id, village_id, stars, text) VALUES ($1,$2,$3,$4) RETURNING id', [ctx.user.id, v.id, stars, text]);
  return { id: r[0].id };
}, { auth: true });

on('GET', '/reviews', async ctx => ({
  reviews: await q(`SELECT r.id, r.village_id AS village, r.stars, r.text, r.reply, ${MS('r.created_at')} AS at, u.name FROM reviews r JOIN users u ON u.id = r.user_id ORDER BY r.id DESC LIMIT 60`),
}));

on('POST', '/questions', async ctx => {
  const { v } = await villageOf(ctx, ctx.body.village);
  if (!rateLimit('qs|' + ctx.user.id, 8, 3600e3)) throw new HttpError(429, 'Bạn gửi câu hỏi quá nhanh, hãy thử lại sau');
  const text = str(ctx.body.text, 3, 300, 'Câu hỏi');
  const r = await q('INSERT INTO questions (user_id, village_id, text) VALUES ($1,$2,$3) RETURNING id', [ctx.user.id, v.id, text]);
  return { id: r[0].id };
}, { auth: true });

/* ---------- Cộng đồng ---------- */
on('GET', '/posts', async ctx => {
  const uid = ctx.user?.id ?? 0;
  const posts = await q(`SELECT p.id, p.village_id AS village, p.text, p.img, ${MS('p.created_at')} AS at, u.name, p.user_id AS uid,
      (SELECT count(*)::int FROM post_likes l WHERE l.post_id = p.id) AS likes,
      EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id = p.id AND l.user_id = $1) AS liked
    FROM posts p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 40`, [uid]);
  if (posts.length) {
    const cs = await q(`SELECT c.id, c.post_id, c.text, ${MS('c.created_at')} AS at, u.name FROM post_comments c JOIN users u ON u.id = c.user_id WHERE c.post_id = ANY($1::int[]) ORDER BY c.id`, ['{' + posts.map(p => p.id).join(',') + '}']);
    for (const p of posts) p.comments = cs.filter(c => c.post_id === p.id);
  }
  return { posts };
});

on('POST', '/posts', async ctx => {
  const { v } = await villageOf(ctx, ctx.body.village);
  if (!rateLimit('po|' + ctx.user.id, 6, 3600e3)) throw new HttpError(429, 'Bạn đăng bài quá nhanh, hãy thử lại sau');
  const text = str(ctx.body.text, 2, 1000, 'Nội dung bài viết'), img = image(ctx.body.img);
  const r = await q('INSERT INTO posts (user_id, village_id, text, img) VALUES ($1,$2,$3,$4) RETURNING id', [ctx.user.id, v.id, text, img]);
  return { id: r[0].id };
}, { auth: true });

on('POST', '/posts/:id/like', async ctx => {
  const id = int(ctx.params.id, 1, 2e9, 'Bài viết');
  if (!(await q('SELECT 1 FROM posts WHERE id = $1', [id])).length) throw new HttpError(404, 'Bài viết không còn');
  const del = await q('DELETE FROM post_likes WHERE post_id = $1 AND user_id = $2 RETURNING 1', [id, ctx.user.id]);
  if (!del.length) await q('INSERT INTO post_likes (post_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, ctx.user.id]);
  const n = (await q('SELECT count(*)::int AS n FROM post_likes WHERE post_id = $1', [id]))[0].n;
  return { liked: !del.length, likes: n };
}, { auth: true });

on('POST', '/posts/:id/comments', async ctx => {
  const id = int(ctx.params.id, 1, 2e9, 'Bài viết');
  if (!rateLimit('pc|' + ctx.user.id, 20, 3600e3)) throw new HttpError(429, 'Bạn bình luận quá nhanh, hãy thử lại sau');
  const text = str(ctx.body.text, 1, 300, 'Bình luận');
  if (!(await q('SELECT 1 FROM posts WHERE id = $1', [id])).length) throw new HttpError(404, 'Bài viết không còn');
  await q('INSERT INTO post_comments (post_id, user_id, text) VALUES ($1,$2,$3)', [id, ctx.user.id, text]);
  return { ok: true };
}, { auth: true });

on('DELETE', '/posts/:id', async ctx => {
  const id = int(ctx.params.id, 1, 2e9, 'Bài viết');
  const r = ctx.user.role === 'admin' ? await q('DELETE FROM posts WHERE id = $1 RETURNING 1', [id]) : await q('DELETE FROM posts WHERE id = $1 AND user_id = $2 RETURNING 1', [id, ctx.user.id]);
  if (!r.length) throw new HttpError(403, 'Bạn không xóa được bài này');
  return { ok: true };
}, { auth: true });

/* ---------- Sự kiện (tháng bất kỳ) ---------- */
on('GET', '/events', async ctx => {
  const from = ymd(ctx.query.from, 'Từ ngày'), to = ymd(ctx.query.to, 'Đến ngày');
  return { events: await q(`SELECT id, village_id AS village, title, ${DAY('date')} AS date, time, description AS "desc" FROM events WHERE date BETWEEN $1::date AND $2::date ORDER BY date, time LIMIT 400`, [from, to]) };
});

/* ---------- Hộ chiếu điện tử: nhận dấu bằng mã QR của cơ sở ---------- */
on('POST', '/stamps', async ctx => {
  const K = await kb(origin(ctx.req));
  let raw = String(ctx.body.code || '').trim().toUpperCase();
  const m = raw.match(/^LANGKE\|[A-Z]+\|(\S+)$/); if (m) raw = m[1];
  const v = K.villages.find(x => stampCode(x.id) === raw);
  if (!v) throw new HttpError(400, 'Mã không hợp lệ. Kiểm tra lại mã in dưới QR của cơ sở.');
  const ins = await q(`INSERT INTO stamps (user_id, village_id, stamped_on) VALUES ($1,$2,$3::date) ON CONFLICT DO NOTHING RETURNING 1`, [ctx.user.id, v.id, vnToday()]);
  const all = await q(`SELECT village_id, ${DAY('stamped_on')} AS d FROM stamps WHERE user_id = $1`, [ctx.user.id]);
  return { village: v.id, already: !ins.length, stamps: Object.fromEntries(all.map(r => [r.village_id, r.d])) };
}, { auth: true });
