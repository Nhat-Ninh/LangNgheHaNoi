// Kiểm thử đầu-cuối cho API trên một máy chủ đang chạy: BASE=http://localhost:3000 node scripts/smoke-test.mjs
const BASE = process.env.BASE || 'http://localhost:3000';
let pass = 0, fail = 0;
const jar = {};
async function call(who, method, url, body, extraHeaders = {}) {
  const r = await fetch(BASE + url, {
    method, headers: { 'Content-Type': 'application/json', ...(jar[who] ? { Cookie: jar[who] } : {}), ...extraHeaders },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const sc = r.headers.get('set-cookie'); if (sc) jar[who] = sc.split(';')[0].replace(/lk=$/, '') || '';
  if (sc && /lk=;/.test(sc)) delete jar[who];
  const j = await r.json().catch(() => ({}));
  return { s: r.status, j };
}
const t = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? '  ok ' : ' LỖI'}  ${name}${ok ? '' : '  ' + extra}`); };
const uniq = Date.now().toString(36);
const tomorrow = new Date(Date.now() + 7 * 3600e3 + 864e5).toISOString().slice(0, 10);

let r = await call('anon', 'GET', '/api/bootstrap');
t('bootstrap công khai', r.s === 200 && r.j.dbOk === true && r.j.user === null, JSON.stringify(r.j).slice(0, 200));
r = await call('anon', 'POST', '/api/bookings', { village: 'battrang' });
t('đặt lịch khi chưa đăng nhập bị chặn (401)', r.s === 401);
r = await call('anon', 'POST', '/api/auth/login', { username: 'admin', password: 'sai' });
t('đăng nhập sai mật khẩu (401)', r.s === 401);

r = await call('admin', 'POST', '/api/auth/login', { username: 'admin', password: 'admin' });
t('admin/admin đăng nhập được', r.s === 200 && r.j.user?.role === 'admin', JSON.stringify(r.j));
r = await call('anon', 'GET', '/api/admin/overview');
t('khách không vào được trang quản trị (401)', r.s === 401);

r = await call('u1', 'POST', '/api/auth/register', { name: 'Khách Thử', username: 'khach_' + uniq, password: 'matkhau1', email: `k${uniq}@example.com` });
t('đăng ký tài khoản khách', r.s === 200 && r.j.user?.role === 'user', JSON.stringify(r.j));
r = await call('u1', 'POST', '/api/auth/register', { name: 'Trùng', username: 'khach_' + uniq, password: 'matkhau1' });
t('đăng ký trùng tên đăng nhập (409)', r.s === 409);
r = await call('u1', 'GET', '/api/admin/users');
t('khách thường bị chặn khỏi API admin (403)', r.s === 403);

r = await call('u1', 'POST', '/api/bookings', { village: 'battrang', workshop: 'battrang-w0', date: tomorrow, slot: '08:30', guests: 3, name: 'Khách Thử', phone: '0912345678', note: 'Có trẻ nhỏ' });
t('khách đặt lịch Bát Tràng', r.s === 200 && r.j.booking?.status === 'pending', JSON.stringify(r.j));
const bid = r.j.booking?.id;
r = await call('u1', 'POST', '/api/bookings', { village: 'battrang', workshop: 'battrang-w0', date: tomorrow, slot: '08:30', guests: 99, name: 'A B', phone: '0912345678' });
t('vượt sức chứa bị từ chối (409)', r.s === 409, JSON.stringify(r.j));
r = await call('u1', 'POST', '/api/bookings', { village: 'battrang', workshop: 'battrang-w0', date: '2020-01-01', slot: '08:30', guests: 1, name: 'A B', phone: '0912345678' });
t('ngày quá khứ bị từ chối (400)', r.s === 400);
r = await call('u1', 'GET', '/api/bookings/mine');
t('khách thấy lịch của mình', r.s === 200 && r.j.bookings.some(b => b.id === bid));
r = await call('u1', 'GET', `/api/availability?workshop=battrang-w0&date=${tomorrow}`);
t('số chỗ đã đặt cập nhật', r.j.booked?.['08:30'] === 3, JSON.stringify(r.j));

r = await call('admin', 'GET', '/api/admin/bookings');
t('admin thấy lịch của khách', r.s === 200 && r.j.bookings.some(b => b.id === bid && b.username === 'khach_' + uniq));
r = await call('admin', 'PATCH', `/api/admin/bookings/${bid}`, { status: 'confirmed', reply: 'Hẹn gặp bạn' });
t('admin xác nhận lịch', r.s === 200);
r = await call('u1', 'GET', '/api/bookings/mine');
t('khách thấy trạng thái đã xác nhận + lời nhắn', r.j.bookings.find(b => b.id === bid)?.status === 'confirmed' && r.j.bookings.find(b => b.id === bid)?.reply === 'Hẹn gặp bạn');

r = await call('u1', 'POST', '/api/reviews', { village: 'battrang', stars: 5, text: 'Rất thích buổi nặn gốm' });
t('khách viết đánh giá', r.s === 200);
r = await call('u1', 'POST', '/api/questions', { village: 'vanphuc', text: 'Có hướng dẫn tiếng Anh không?' });
t('khách hỏi cơ sở', r.s === 200);
r = await call('u1', 'POST', '/api/posts', { village: 'battrang', text: 'Chuyến đi rất vui' });
t('khách đăng bài', r.s === 200);
const pid = r.j.id;
r = await call('u1', 'POST', `/api/posts/${pid}/like`, {});
t('thích bài viết', r.s === 200 && r.j.likes === 1);
r = await call('u1', 'POST', `/api/posts/${pid}/comments`, { text: 'Cảm ơn bạn' });
r = await call('anon', 'GET', '/api/posts');
t('khách vãng lai xem được bài + bình luận', r.s === 200 && r.j.posts[0]?.comments?.length === 1 && r.j.posts[0].likes === 1);
r = await call('u1', 'POST', '/api/posts', { village: 'battrang', text: 'có ảnh', img: 'data:text/html;base64,AAAA' });
t('ảnh không phải JPEG/PNG/WebP bị chặn (400)', r.s === 400);

r = await call('admin', 'GET', '/api/admin/qr');
const code = r.j.codes?.find(c => c.village === 'battrang');
t('admin lấy mã QR hộ chiếu', r.s === 200 && /^LK-BATT-/.test(code?.code || ''));
r = await call('u1', 'POST', '/api/stamps', { code: 'LK-BATT-XXXX' });
t('mã dấu sai bị từ chối (400)', r.s === 400);
r = await call('u1', 'POST', '/api/stamps', { code: code.payload });
t('quét QR nhận dấu hộ chiếu', r.s === 200 && r.j.stamps?.battrang);
r = await call('u1', 'POST', '/api/stamps', { code: code.code });
t('nhận lại cùng dấu → báo đã có', r.j.already === true);

r = await call('admin', 'PUT', '/api/admin/biz/battrang', { workshops: [{ id: 'battrang-w0', name: 'Nặn gốm trên bàn xoay', duration: 90, price: 135000, capacity: 20, slots: '08:30, 14:00', active: true }] });
t('admin sửa giá buổi trải nghiệm', r.s === 200 && r.j.biz.workshops[0].price === 135000, JSON.stringify(r.j));
r = await call('admin', 'POST', '/api/admin/events', { village: 'battrang', title: 'Ngày hội gốm', date: tomorrow, time: '09:00', desc: 'Thử' });
t('admin thêm sự kiện', r.s === 200);
r = await call('anon', 'GET', '/api/bootstrap');
t('bootstrap trả về giá đã sửa + sự kiện', r.j.biz?.battrang?.workshops?.[0]?.price === 135000 && r.j.events.some(e => e.title === 'Ngày hội gốm') && r.j.ratings?.battrang?.n >= 1);
r = await call('admin', 'GET', '/api/admin/overview');
t('tổng quan admin', r.s === 200 && r.j.users >= 2 && r.j.byStatus.confirmed?.n >= 1, JSON.stringify(r.j).slice(0, 160));
r = await call('admin', 'GET', '/api/admin/users');
const uid = r.j.users?.find(u => u.username === 'khach_' + uniq)?.id;
t('admin xem danh sách người dùng', !!uid);
r = await call('admin', 'PATCH', `/api/admin/users/${uid}`, { role: 'admin' });
r = await call('admin', 'PATCH', `/api/admin/users/${uid}`, { role: 'user' });
t('admin đổi vai trò người dùng', r.s === 200);
r = await call('admin', 'DELETE', '/api/admin/users/1');
t('không thể xóa quản trị viên cuối / chính mình', r.s === 400);
r = await call('u1', 'POST', `/api/bookings/${bid}/cancel`, {});
t('khách hủy lịch của mình', r.s === 200);
r = await call('anon', 'POST', '/api/chat', { messages: [{ role: 'user', content: 'xin chào' }] });
t('chat khi chưa có khóa Gemini → 503 ai_disabled (để giao diện dùng trợ lý dự phòng)', r.s === 503 && r.j.code === 'ai_disabled', JSON.stringify(r.j));
r = await call('u1', 'POST', '/api/auth/logout', {});
r = await call('u1', 'GET', '/api/auth/me');
t('đăng xuất xong không còn phiên', r.j.user === null);
r = await call('anon', 'POST', '/api/auth/login', { username: 'x' }, { Origin: 'https://evil.example' });
t('chặn yêu cầu ghi từ trang lạ (403)', r.s === 403);

console.log(`\n${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
