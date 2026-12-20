// Bảng quản trị (chỉ tài khoản admin): tổng quan, lịch đặt, người dùng, làng và giá, hộp thư, sự kiện, mã QR.
import { $, $$, esc, api, busy, toast, vnd, dmy, when, compress, loadScript, ymd, stars } from './util.js';
import { S, workshopsOf, productsOf, profileOf } from './state.js';
import { art } from './art.js';

const TABS = [['ov', 'Tổng quan'], ['bk', 'Lịch đặt'], ['us', 'Người dùng'], ['vl', 'Làng, giá, sản phẩm'], ['ib', 'Hộp thư'], ['ev', 'Sự kiện'], ['qr', 'Mã QR hộ chiếu']];
const ST = { pending: ['wait', 'Chờ xác nhận'], confirmed: ['ok', 'Đã xác nhận'], rejected: ['no', 'Từ chối'], cancelled: ['no', 'Đã hủy'] };
let tab = 'ov', pendingN = 0;
const vname = id => S.byId[id]?.name || id;
const vopts = (sel = '') => S.villages.map(v => `<option value="${v.id}" ${v.id === sel ? 'selected' : ''}>${esc(v.name)}</option>`).join('');
const body = () => $('#bz');

export async function renderAdmin() {
  if (S.user?.role !== 'admin') { body().innerHTML = '<div class="empty">Chỉ quản trị viên được xem mục này.</div>'; return; }
  drawNav(); await TAB[tab]();
}
function drawNav() {
  $('#bnav').innerHTML = TABS.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" data-t="${k}" type="button">${l}${k === 'bk' && pendingN ? `<span class="ct">${pendingN}</span>` : ''}</button>`).join('');
}
const loading = () => (body().innerHTML = '<div class="skel"></div>');
const fail = e => (body().innerHTML = `<div class="empty">${esc(e.message)}</div>`);

const TAB = {
  async ov() {
    loading(); let o; try { o = await api('/admin/overview'); } catch (e) { return fail(e); }
    const bs = o.byStatus, g = s => bs[s]?.n || 0; pendingN = g('pending'); drawNav();
    const max = Math.max(1, ...o.ahead.map(a => a.g));
    const days = []; for (let i = 0; i < 14; i++) { const d = ymd(new Date(Date.now() + i * 864e5)); days.push([d, o.ahead.find(a => a.d === d)?.g || 0]); }
    const rows = S.villages.map(v => [v, o.viewsByVillage[v.id] || 0, o.bookingsByVillage[v.id]?.n || 0, o.interests[v.id] || 0]).sort((a, b) => b[1] - a[1]);
    const mv = Math.max(1, ...rows.map(r => r[1]));
    body().innerHTML = `<div class="kpi"><div><b>${o.users}</b><span>Tài khoản</span></div><div><b>${g('pending')}</b><span>Lịch chờ xác nhận</span></div><div><b>${g('confirmed')}</b><span>Lịch đã xác nhận (${bs.confirmed?.g || 0} khách)</span></div><div><b>${Object.values(o.viewsByVillage).reduce((a, b) => a + b, 0)}</b><span>Lượt xem làng, 14 ngày</span></div></div>
    <div class="panel"><h3>Khách đã đặt trong 14 ngày tới</h3><div class="bars">${days.map(([d, n]) => `<div><i style="height:${Math.max(2, n / max * 100)}%">${n ? `<em>${n}</em>` : ''}</i><span>${d.slice(8)}/${d.slice(5, 7)}</span></div>`).join('')}</div></div>
    <div class="panel"><h3>Làng được quan tâm (14 ngày)</h3>${rows.map(([v, n, b, i]) => `<div class="hbar"><span>${esc(v.name)}</span><i style="width:${Math.max(2, n / mv * 100)}%"></i><b>${n}</b></div>${b || i ? `<div class="small mute" style="margin:-4px 0 4px 0">${b} lịch đặt · ${i} người quan tâm</div>` : ''}`).join('')}</div>
    <div class="two"><div class="panel"><h3>Lịch đặt mới nhất</h3>${o.latest.map(b => `<div class="small" style="padding:5px 0;border-bottom:1px solid var(--line)"><b>${esc(b.name)}</b> · ${esc(vname(b.village))} · ${dmy(b.date)} ${esc(b.slot)} · ${b.guests} khách <span class="badge ${ST[b.status][0]}">${ST[b.status][1]}</span></div>`).join('') || '<span class="mute">Chưa có.</span>'}</div>
    <div class="panel"><h3>Tài khoản mới</h3>${o.newest.map(u => `<div class="small" style="padding:5px 0;border-bottom:1px solid var(--line)"><b>${esc(u.name)}</b> · @${esc(u.username)} · ${when(u.since)}</div>`).join('')}</div></div>
    <div class="panel"><h3>Tình trạng kết nối</h3><div class="chips"><span class="badge ok">Cơ sở dữ liệu</span><span class="badge ${o.env.ai ? 'ok' : 'wait'}">Gemini ${o.env.ai ? 'đã bật' : 'chưa bật'}</span><span class="badge ${o.env.maps ? 'ok' : 'wait'}">Google Maps ${o.env.maps ? 'đã bật' : 'chưa có khóa (đang dùng bản nhúng)'}</span><span class="badge ${o.env.google ? 'ok' : 'wait'}">Đăng nhập Google ${o.env.google ? 'đã bật' : 'chưa bật'}</span></div>
    ${o.env.adminPwFromEnv ? '' : '<p class="formerr" style="margin-top:10px">Tài khoản admin đang dùng mật khẩu mặc định admin/admin. Hãy đặt biến môi trường ADMIN_PASSWORD trên Vercel hoặc đổi mật khẩu ở mục Người dùng trước khi mở trang cho khách.</p>'}</div>`;
  },

  async bk(f = {}) {
    loading(); let r; try { r = await api(`/admin/bookings?${new URLSearchParams(Object.entries(f).filter(x => x[1]))}`); } catch (e) { return fail(e); }
    pendingN = r.bookings.filter(b => b.status === 'pending').length; drawNav();
    body().innerHTML = `<div class="toolbar"><select id="fS" aria-label="Lọc trạng thái"><option value="">Mọi trạng thái</option>${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${v[1]}</option>`).join('')}</select><select id="fV" aria-label="Lọc làng"><option value="">Mọi làng</option>${vopts(f.village)}</select><span class="small mute">${r.bookings.length} yêu cầu</span></div>
    <div class="list">${r.bookings.map(b => `<article class="item"><div class="h"><b>${esc(vname(b.village))}: ${esc(b.wname)}</b><span class="badge ${ST[b.status][0]}">${ST[b.status][1]}</span></div>
      <div class="small">${dmy(b.date)} lúc ${esc(b.slot)} · ${b.guests} khách · ${vnd(b.price * b.guests)}</div>
      <div class="small mute">Khách: <b>${esc(b.name)}</b> · ${esc(b.phone)} · tài khoản @${esc(b.username)}${b.email ? ' (' + esc(b.email) + ')' : ''} · đặt lúc ${when(b.at)}</div>${b.note ? `<div class="small">Ghi chú: ${esc(b.note)}</div>` : ''}
      <div class="mini" data-b="${b.id}"><select aria-label="Trạng thái">${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${b.status === k ? 'selected' : ''}>${v[1]}</option>`).join('')}</select><input placeholder="Nhắn cho khách (hiện ở Lịch đặt của họ)" value="${esc(b.reply || '')}" maxlength="200" aria-label="Lời nhắn"><button class="btn sm" data-save type="button">Lưu</button><button class="btn sm ghost" data-rm type="button" aria-label="Xóa lịch">Xóa</button></div></article>`).join('') || '<div class="empty">Chưa có yêu cầu đặt lịch nào khớp bộ lọc.</div>'}</div>`;
    const re = () => TAB.bk({ status: $('#fS').value, village: $('#fV').value });
    $('#fS').onchange = re; $('#fV').onchange = re;
    body().onclick = e => {
      const row = e.target.closest('[data-b]'); if (!row) return; const id = row.dataset.b;
      if (e.target.closest('[data-save]')) busy(e.target, async () => { await api('/admin/bookings/' + id, { method: 'PATCH', body: { status: row.querySelector('select').value, reply: row.querySelector('input').value } }); toast('Đã cập nhật lịch đặt'); re(); });
      if (e.target.closest('[data-rm]') && confirm('Xóa hẳn lịch đặt này? Không khôi phục được.')) busy(e.target, async () => { await api('/admin/bookings/' + id, { method: 'DELETE' }); re(); });
    };
  },

  async us() {
    loading(); let r; try { r = await api('/admin/users'); } catch (e) { return fail(e); }
    body().innerHTML = `<div class="scroll"><table class="utable stack"><thead><tr><th>Tài khoản</th><th>Liên hệ</th><th>Vai trò</th><th>Hoạt động</th><th></th></tr></thead><tbody>${r.users.map(u => `<tr data-u="${u.id}"><td data-l="Tài khoản"><b>${esc(u.name)}</b><br>@${esc(u.username)} ${u.google ? '<span class="badge demo">Google</span>' : ''}</td><td data-l="Liên hệ">${esc(u.email || '')}</td>
      <td data-l="Vai trò"><select aria-label="Vai trò"><option value="user" ${u.role === 'user' ? 'selected' : ''}>Khách</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Quản trị</option></select></td><td data-l="Hoạt động" class="small">${u.bookings} lịch · ${u.stamps} dấu<br>Từ ${when(u.since)}</td>
      <td><div class="acts2" style="margin:0"><button class="btn sm" data-role type="button">Lưu vai trò</button><button class="btn sm ghost" data-pw type="button">Đặt lại mật khẩu</button><button class="btn sm ghost" data-del type="button">Xóa</button></div></td></tr>`).join('')}</tbody></table></div>`;
    body().onclick = e => {
      const tr = e.target.closest('[data-u]'); if (!tr) return; const id = tr.dataset.u;
      if (e.target.closest('[data-role]')) busy(e.target, async () => { await api('/admin/users/' + id, { method: 'PATCH', body: { role: tr.querySelector('select').value } }); toast('Đã cập nhật vai trò'); });
      if (e.target.closest('[data-pw]')) { const p = prompt('Nhập mật khẩu mới cho tài khoản này (tối thiểu 6 ký tự):'); if (p) busy(e.target, async () => { await api('/admin/users/' + id, { method: 'PATCH', body: { password: p } }); toast('Đã đặt lại mật khẩu'); }); }
      if (e.target.closest('[data-del]') && confirm('Xóa tài khoản này cùng toàn bộ lịch đặt, dấu hộ chiếu và bài viết của họ? Không khôi phục được.')) busy(e.target, async () => { await api('/admin/users/' + id, { method: 'DELETE' }); TAB.us(); });
    };
  },

  async vl(vid = S.villages[0].id) {
    const v = S.byId[vid], prof = profileOf(vid) || {}, ws = (S.biz[vid]?.workshops || workshopsOf(vid).map(({ _i, ...w }) => w)), ps = productsOf(vid);
    const wsRow = (w = {}) => `<div class="panel" data-w style="box-shadow:none;border:1px solid var(--line)"><div class="row2"><label class="fld"><span>Tên buổi</span><input data-k="name" value="${esc(w.name || '')}" required></label><label class="fld"><span>Mã buổi</span><input data-k="id" value="${esc(w.id || '')}" placeholder="tự sinh nếu để trống"></label></div>
      <label class="fld"><span>Mô tả ngắn</span><input data-k="desc" value="${esc(w.desc || '')}"></label><div class="row2"><label class="fld"><span>Giá mỗi khách (đ)</span><input data-k="price" type="number" min="0" value="${w.price ?? 0}"></label><label class="fld"><span>Thời lượng (phút)</span><input data-k="duration" type="number" min="15" value="${w.duration ?? 60}"></label></div>
      <div class="row2"><label class="fld"><span>Số khách tối đa mỗi giờ</span><input data-k="capacity" type="number" min="1" value="${w.capacity ?? 10}"></label><label class="fld"><span>Khung giờ (cách nhau dấu phẩy)</span><input data-k="slots" value="${esc(w.slots || '08:30, 14:00')}"></label></div>
      <label class="chip" style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" data-k="active" ${w.active === false ? '' : 'checked'}> Đang nhận đặt lịch</label> <label class="chip" style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" data-k="est" ${w.est ? 'checked' : ''}> Giá dự kiến</label> <button class="btn sm ghost" data-rmw type="button">Xóa buổi này</button></div>`;
    const prRow = (p = {}) => `<div class="panel" data-p style="box-shadow:none;border:1px solid var(--line)"><div class="row2"><label class="fld"><span>Tên sản phẩm</span><input data-k="name" value="${esc(p.name || '')}" required></label><label class="fld"><span>Giá (ghi cả khoảng, nguồn)</span><input data-k="price" value="${esc(p.priceRange || p.price || '')}"></label></div>
      <div class="row2"><label class="fld"><span>Loại</span><input data-k="category" value="${esc(p.category || '')}"></label><label class="fld"><span>Chất liệu</span><input data-k="material" value="${esc(p.material || '')}"></label></div><label class="fld"><span>Mô tả, đặc điểm</span><input data-k="desc" value="${esc(p.desc || p.features || '')}"></label>
      <input type="hidden" data-k="id" value="${esc(p.id || '')}"><input type="hidden" data-k="technique" value="${esc(p.technique || '')}"><input type="hidden" data-k="care" value="${esc(p.care || '')}"><input type="hidden" data-k="giftFit" value="${esc(p.giftFit || '')}"><input type="hidden" data-k="priceSource" value="${esc(p.priceSource || '')}"><input type="hidden" data-k="img" value="${esc(p.img || '')}">
      <button class="btn sm ghost" data-rmp type="button">Xóa sản phẩm</button></div>`;
    body().innerHTML = `<label class="fld" style="max-width:320px"><span>Chọn làng</span><select id="vSel">${vopts(vid)}</select></label>
    <div class="panel"><h3>Hồ sơ cơ sở và ảnh bìa</h3><form id="pfF2"><div class="ed"><div class="im" id="coverPrev">${prof.img ? `<img src="${esc(prof.img)}" alt="">` : art(vid)}</div><div><label class="btn sm ghost" style="cursor:pointer">Tải ảnh bìa lên<input type="file" accept="image/*" id="coverIn" hidden></label> <button class="btn sm ghost" type="button" id="coverRm">Bỏ ảnh tải lên</button><p class="note">Ảnh được nén ngay trên máy bạn (tối đa 800 px). Chỉ tải ảnh bạn có quyền sử dụng.</p></div></div>
    <input type="hidden" name="img" value="${esc(prof.img || '')}"><div class="row2"><label class="fld"><span>Tên cơ sở</span><input name="name" value="${esc(prof.name || v.name)}" required minlength="2"></label><label class="fld"><span>Số điện thoại</span><input name="phone" value="${esc(prof.phone || '')}"></label></div>
    <label class="fld"><span>Địa chỉ</span><input name="address" value="${esc(prof.address || '')}"></label><label class="fld"><span>Giới thiệu</span><textarea name="story">${esc(prof.story || '')}</textarea></label><button class="btn sm" type="submit">Lưu hồ sơ</button></form></div>
    <div class="panel"><h3>Buổi trải nghiệm và giá</h3><div id="wsBox" class="list">${ws.map(wsRow).join('')}</div><div class="acts2"><button class="btn sm ghost" id="addW" type="button">Thêm buổi</button><button class="btn sm" id="saveW" type="button">Lưu buổi trải nghiệm</button></div></div>
    <div class="panel"><h3>Sản phẩm của làng</h3><p class="note" style="margin:0 0 8px">Khi lưu, danh sách này thay hoàn toàn danh sách mặc định của làng trên trang.</p><div id="prBox" class="list">${ps.map(prRow).join('')}</div><div class="acts2"><button class="btn sm ghost" id="addP" type="button">Thêm sản phẩm</button><button class="btn sm" id="saveP" type="button">Lưu sản phẩm</button></div></div>
    <div class="panel"><h3>Khôi phục</h3><p class="small mute" style="margin:0 0 8px">Xóa mọi chỉnh sửa của làng này và quay lại dữ liệu mặc định.</p><button class="btn sm ghost" id="resetV" type="button">Khôi phục dữ liệu mặc định</button></div>`;
    const after = async r => { S.biz[vid] = r.biz; const { refreshHome } = await import('./home.js'); refreshHome(); toast('Đã lưu'); };
    $('#vSel').onchange = e => TAB.vl(e.target.value);
    $('#coverIn').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const d = await compress(f, 800, .68); $('#pfF2').img.value = d; $('#coverPrev').innerHTML = `<img src="${d}" alt="">`; } catch (x) { toast(x.message, true); } };
    $('#coverRm').onclick = () => { $('#pfF2').img.value = ''; $('#coverPrev').innerHTML = art(vid); };
    $('#pfF2').onsubmit = e => { e.preventDefault(); const f = e.target; busy(f.querySelector('[type=submit]'), async () => after(await api('/admin/biz/' + vid, { method: 'PUT', body: { profile: Object.fromEntries(new FormData(f)) } }))); };
    const read = (sel, extra) => $$(sel).map(el => { const o = {}; $$('[data-k]', el).forEach(i => (o[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? +i.value : i.value)); return o; }).filter(o => o.name);
    $('#addW').onclick = () => $('#wsBox').insertAdjacentHTML('beforeend', wsRow({ est: true }));
    $('#addP').onclick = () => $('#prBox').insertAdjacentHTML('beforeend', prRow());
    body().onclick = e => { e.target.closest('[data-rmw]')?.closest('[data-w]').remove(); e.target.closest('[data-rmp]')?.closest('[data-p]').remove(); };
    $('#saveW').onclick = e => busy(e.target, async () => after(await api('/admin/biz/' + vid, { method: 'PUT', body: { workshops: read('[data-w]') } })));
    $('#saveP').onclick = e => busy(e.target, async () => after(await api('/admin/biz/' + vid, { method: 'PUT', body: { products: read('[data-p]') } })));
    $('#resetV').onclick = e => { if (confirm('Xóa mọi chỉnh sửa của làng này và quay lại dữ liệu mặc định?')) busy(e.target, async () => { await api('/admin/biz/' + vid, { method: 'DELETE' }); delete S.biz[vid]; const { refreshHome } = await import('./home.js'); refreshHome(); toast('Đã khôi phục'); TAB.vl(vid); }); };
  },

  async ib() {
    loading(); let r; try { r = await api('/admin/inbox'); } catch (e) { return fail(e); }
    const un = r.questions.filter(x => !x.answer).length + r.reviews.filter(x => !x.reply).length;
    body().innerHTML = `<p class="small mute">${un ? `${un} mục chưa phản hồi` : 'Đã phản hồi hết'}</p><h3>Câu hỏi của khách</h3><div class="list">${r.questions.map(x => `<article class="item"><div class="h"><b>${esc(x.name)} hỏi ${esc(vname(x.village))}</b><span class="small mute">${when(x.at)}</span></div><p style="margin:6px 0">${esc(x.text)}</p>
      <div class="mini" data-q="${x.id}"><input value="${esc(x.answer)}" placeholder="Trả lời (hiện công khai ở trang làng)" maxlength="500" aria-label="Trả lời"><button class="btn sm" data-ans type="button">Lưu</button><button class="btn sm ghost" data-rm type="button">Xóa</button></div></article>`).join('') || '<div class="empty">Chưa có câu hỏi nào.</div>'}</div>
    <h3 style="margin-top:22px">Đánh giá</h3><div class="list">${r.reviews.map(x => `<article class="item"><div class="h"><b>${esc(x.name)} · ${esc(vname(x.village))}</b><span class="stars">${stars(x.stars)}</span></div><p style="margin:6px 0">${esc(x.text)}</p>
      <div class="mini" data-r="${x.id}"><input value="${esc(x.reply)}" placeholder="Phản hồi công khai" maxlength="500" aria-label="Phản hồi"><button class="btn sm" data-rep type="button">Lưu</button><button class="btn sm ghost" data-rm type="button">Xóa</button></div></article>`).join('') || '<div class="empty">Chưa có đánh giá nào.</div>'}</div>`;
    body().onclick = e => {
      const q = e.target.closest('[data-q]'), r2 = e.target.closest('[data-r]'), row = q || r2; if (!row) return;
      const base = q ? '/admin/questions/' : '/admin/reviews/', id = row.dataset.q || row.dataset.r, val = row.querySelector('input').value;
      if (e.target.closest('[data-ans],[data-rep]')) { if (!val.trim()) return toast('Hãy nhập nội dung phản hồi', true); busy(e.target, async () => { await api(base + id, { method: 'PATCH', body: q ? { answer: val } : { reply: val } }); toast('Đã lưu phản hồi'); }); }
      if (e.target.closest('[data-rm]') && confirm('Xóa mục này?')) busy(e.target, async () => { await api(base + id, { method: 'DELETE' }); TAB.ib(); });
    };
  },

  async ev() {
    loading(); const t0 = new Date(); let r; try { r = await api(`/events?from=${ymd(new Date(t0.getFullYear(), t0.getMonth() - 1, 1))}&to=${ymd(new Date(t0.getFullYear() + 1, t0.getMonth(), 1))}`); } catch (e) { return fail(e); }
    body().innerHTML = `<div class="panel"><h3>Thêm sự kiện</h3><form id="evF"><div class="row2"><label class="fld"><span>Làng</span><select name="village">${vopts()}</select></label><label class="fld"><span>Tên sự kiện</span><input name="title" required minlength="2" maxlength="100"></label></div>
    <div class="row2"><label class="fld"><span>Ngày</span><input type="date" name="date" required></label><label class="fld"><span>Giờ</span><input type="time" name="time"></label></div><label class="fld"><span>Mô tả</span><input name="desc" maxlength="500"></label><button class="btn sm" type="submit">Đăng sự kiện</button></form></div>
    <div class="list">${r.events.map(x => `<article class="item"><div class="h"><b>${esc(x.title)}</b><button class="btn sm ghost" data-del="${x.id}" type="button">Xóa</button></div><div class="small mute">${dmy(x.date)} ${esc(x.time || '')} · ${esc(vname(x.village))}</div>${x.desc ? `<div class="small">${esc(x.desc)}</div>` : ''}</article>`).join('') || '<div class="empty">Chưa có sự kiện nào.</div>'}</div>`;
    const after = async () => { const b = await api('/bootstrap'); S.events = b.events; (await import('./events.js')).bustEvents(); TAB.ev(); };
    $('#evF').onsubmit = e => { e.preventDefault(); busy(e.target.querySelector('[type=submit]'), async () => { await api('/admin/events', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Đã đăng sự kiện'); after(); }); };
    body().onclick = e => { const b = e.target.closest('[data-del]'); if (b && confirm('Xóa sự kiện này?')) busy(b, async () => { await api('/admin/events/' + b.dataset.del, { method: 'DELETE' }); after(); }); };
  },

  async qr() {
    loading(); let r; try { [r] = await Promise.all([api('/admin/qr'), loadScript('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js')]); } catch (e) { return fail(e); }
    const svg = p => { const q = qrcode(0, 'M'); q.addData(p); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); };
    body().innerHTML = `<p class="prose small mute">Mỗi cơ sở dán mã QR của làng mình ở nơi dễ thấy. Khách quét hoặc chụp ảnh mã ở mục Hộ chiếu để nhận dấu (mỗi làng một dấu, không đóng trùng). In bảng này và đưa cho từng cơ sở.</p><div class="acts2" style="margin-bottom:14px"><button class="btn sm" onclick="print()" type="button">In tất cả mã</button></div>
    <div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr))">${r.codes.map(c => `<div class="panel" style="text-align:center;margin:0;break-inside:avoid"><div class="qrbox" style="grid-template-columns:1fr"><div class="q" style="margin:0 auto">${svg(c.payload)}</div></div><b>${esc(vname(c.village))}</b><div class="small" style="font-family:monospace">${esc(c.code)}</div></div>`).join('')}</div>`;
  },
};

export function initAdmin() {
  $('#bnav').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; renderAdmin(); } });
}
