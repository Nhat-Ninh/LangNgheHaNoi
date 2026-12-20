// Tài khoản: đăng nhập/đăng ký (form hoặc Google), menu tài khoản, hộ chiếu điện tử, lịch đặt của tôi.
import { $, $$, esc, api, busy, toast, openDlg, loadScript, initial, dmy, vnd, when } from './util.js';
import { S, t } from './state.js';
import { art } from './art.js';

let pending = null, gisReady = false;

export function setUser(u) { S.user = u; document.dispatchEvent(new CustomEvent('userchange')); }

/** Mở hộp thoại đăng nhập; trả về Promise<boolean> (true nếu đăng nhập thành công). */
export function askLogin(tab = 'login') {
  return new Promise(ok => {
    pending = ok; drawAuth(tab); const d = $('#auth'); openDlg(d);
    d.addEventListener('close', () => { if (pending) { pending(!!S.user); pending = null; } }, { once: true });
  });
}
const done = () => { const p = pending; pending = null; $('#auth').close(); p?.(true); };

function drawAuth(tab) {
  const reg = tab === 'register';
  $('#authB').innerHTML = `<h2 id="authT" style="margin:0">${reg ? 'Tạo tài khoản' : 'Đăng nhập'}</h2>
  <p class="mute small" style="margin:0">Tài khoản giúp lưu lịch đặt, dấu hộ chiếu và bài chia sẻ của bạn.</p>
  <div class="authtabs" role="tablist"><button role="tab" aria-selected="${!reg}" data-tab="login" type="button">Đăng nhập</button><button role="tab" aria-selected="${reg}" data-tab="register" type="button">Đăng ký</button></div>
  <div id="ggBox"></div>${S.config.googleClientId ? '<div class="or">hoặc dùng tên đăng nhập</div>' : ''}
  <form id="authF" novalidate>
  ${reg ? '<label class="fld"><span>Họ tên</span><input name="name" autocomplete="name" required minlength="2" maxlength="60"></label>' : ''}
  <label class="fld"><span>${reg ? 'Tên đăng nhập (chữ không dấu, số)' : 'Tên đăng nhập hoặc email'}</span><input name="username" autocomplete="username" required ${reg ? 'minlength="3" maxlength="30" pattern="[a-zA-Z0-9_.\\-]+"' : ''} autocapitalize="none"></label>
  ${reg ? '<label class="fld"><span>Email (không bắt buộc)</span><input name="email" type="email" autocomplete="email"></label>' : ''}
  <label class="fld"><span>Mật khẩu${reg ? ' (tối thiểu 6 ký tự)' : ''}</span><input name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required minlength="${reg ? 6 : 1}"></label>
  <p class="formerr" id="authErr" role="alert"></p><button class="btn" type="submit" style="width:100%">${reg ? 'Tạo tài khoản' : 'Đăng nhập'}</button></form>`;
  $$('[data-tab]', $('#authB')).forEach(b => (b.onclick = () => drawAuth(b.dataset.tab)));
  $('#authF').onsubmit = async e => {
    e.preventDefault(); const f = e.target, err = $('#authErr'); err.textContent = '';
    if (!f.checkValidity()) { err.textContent = f.querySelector(':invalid')?.validationMessage || 'Hãy điền đủ thông tin'; return; }
    const body = Object.fromEntries(new FormData(f));
    await busy(f.querySelector('[type=submit]'), async () => {
      try { const r = await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body }); setUser(r.user); toast(`Xin chào ${r.user.name}!`); done(); } catch (x) { err.textContent = x.message; }
    });
  };
  if (S.config.googleClientId) mountGoogle();
  setTimeout(() => $('#authF input')?.focus(), 60);
}

async function mountGoogle() {
  try {
    await loadScript('https://accounts.google.com/gsi/client');
    if (!gisReady) {
      google.accounts.id.initialize({ client_id: S.config.googleClientId, callback: async resp => {
        try { const r = await api('/auth/google', { method: 'POST', body: { credential: resp.credential } }); setUser(r.user); toast(`Xin chào ${r.user.name}!`); done(); } catch (x) { $('#authErr') && ($('#authErr').textContent = x.message); }
      } });
      gisReady = true;
    }
    const box = $('#ggBox'); if (box) google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'vi', width: 300 });
  } catch { const b = $('#ggBox'); if (b) b.innerHTML = '<p class="small mute">Không tải được Đăng nhập bằng Google. Bạn vẫn đăng nhập được bằng tên đăng nhập.</p>'; }
}

/* ---------- Nút tài khoản trên thanh đầu trang ---------- */
export function renderAcct() {
  const b = $('#acct'), u = S.user;
  $('#navAdmin').hidden = u?.role !== 'admin';
  b.classList.toggle('out', !u);
  b.innerHTML = u ? `<span class="av">${u.picture ? `<img src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">` : esc(initial(u.name))}</span><span class="nm">${esc(u.name)}</span>` : `<span class="nm">${esc(t('login', 'Đăng nhập'))}</span>`;
  b.setAttribute('aria-label', u ? `Tài khoản của ${u.name}` : 'Đăng nhập hoặc đăng ký');
}
function menu() {
  $('.menu')?.remove(); const u = S.user, b = $('#acct');
  const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu');
  m.innerHTML = `<div class="who"><b>${esc(u.name)}</b><span class="small mute">${esc(u.role === 'admin' ? 'Quản trị viên' : u.email || '@' + u.username)}</span></div>
  <a href="#ho-chieu" role="menuitem">Hộ chiếu và lịch đặt của tôi</a>${u.role === 'admin' ? '<a href="#quan-tri" role="menuitem">Quản trị trang</a>' : ''}<button type="button" id="outBtn" role="menuitem">Đăng xuất</button>`;
  $('#top').append(m); b.setAttribute('aria-expanded', 'true');
  const close = () => { m.remove(); b.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', away, true); document.removeEventListener('keydown', esc2); };
  const away = e => { if (!m.contains(e.target) && !b.contains(e.target)) close(); }, esc2 = e => { if (e.key === 'Escape') { close(); b.focus(); } };
  setTimeout(() => { document.addEventListener('click', away, true); document.addEventListener('keydown', esc2); }, 0);
  m.addEventListener('click', e => { if (e.target.closest('a')) close(); });
  $('#outBtn').onclick = async () => { close(); await api('/auth/logout', { method: 'POST', body: {} }).catch(() => {}); setUser(null); if (['#ho-chieu', '#quan-tri'].includes(location.hash)) location.hash = '#trang-chu'; toast('Đã đăng xuất'); };
}
export function initAcct() {
  $('#acct').addEventListener('click', () => (S.user ? ($('.menu') ? $('.menu').remove() : menu()) : askLogin()));
  document.addEventListener('click', e => { if (e.target.closest('[data-login]')) askLogin(); });
}

/* ---------- Hộ chiếu điện tử ---------- */
const STATUS = { pending: ['wait', 'Chờ xác nhận'], confirmed: ['ok', 'Đã xác nhận'], rejected: ['no', 'Bị từ chối'], cancelled: ['no', 'Đã hủy'] };
const TODAY = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); // ngày hiện tại theo giờ Việt Nam

export async function renderPassport(newId) {
  const u = S.user;
  $('#ppGate').hidden = !!u; $('#ppMain').hidden = !u; if (!u) return;
  $('#ppName').textContent = u.name;
  const n = Object.keys(S.stamps).length;
  $('#stampg').innerHTML = S.villages.map(v => `<div class="stamp ${S.stamps[v.id] ? 'on' : ''} ${v.id === newId ? 'new' : ''}" title="${esc(v.name)}${S.stamps[v.id] ? ' · ' + dmy(S.stamps[v.id]) : ''}">${S.photos[v.id]?.[0] ? `<span class="ph"><img src="${esc(S.photos[v.id][0].src)}" alt="" loading="lazy"></span>` : art(v.id)}<span class="nm2">${esc(v.name.replace(/^Làng /, ''))}</span></div>`).join('');
  requestAnimationFrame(() => ($('#ppBar').style.width = Math.min(100, n * 10) + '%'));
  $('#ppTxt').textContent = `${n}/12 dấu. ${n >= 10 ? 'Bạn đã đủ điều kiện nhận quà.' : n >= 5 ? `Còn ${10 - n} dấu nữa để nhận quà.` : `Còn ${5 - n} dấu nữa để nhận voucher.`}`;
  $('#rw').innerHTML = `<div><b>${n >= 5 ? '✓ ' : ''}5 dấu: voucher</b><span class="small">Đưa trang này cho cơ sở khi mua hàng hoặc đặt trải nghiệm tiếp theo.</span></div><div><b>${n >= 10 ? '✓ ' : ''}10 dấu: quà làng nghề</b><span class="small">Nhận tại điểm đón khách của một cơ sở tham gia.</span></div>`;
  loadBookings(); drawAcc();
}

async function loadBookings() {
  const box = $('#myBk'); box.innerHTML = '<div class="skel" style="min-height:70px"></div>';
  try {
    const { bookings } = await api('/bookings/mine'), today = TODAY();
    box.innerHTML = bookings.length ? bookings.map(b => { const [c, l] = STATUS[b.status] || ['', b.status]; return `<div class="item"><div class="h"><b>${esc(S.byId[b.village]?.name || b.village)}: ${esc(b.wname)}</b><span class="badge ${c}">${l}</span></div>
      <div class="small">${dmy(b.date)} lúc ${esc(b.slot)} · ${b.guests} khách · ${vnd(b.price * b.guests)}</div>${b.reply ? `<div class="rep">${esc(b.reply)}</div>` : ''}
      ${['pending', 'confirmed'].includes(b.status) && b.date >= today ? `<div class="acts2"><button class="btn sm ghost" data-cancel="${b.id}" type="button">Hủy lịch</button></div>` : ''}</div>`; }).join('') : '<div class="empty">Bạn chưa đặt lịch nào. Mở một làng và bấm Đặt lịch trải nghiệm.</div>';
    $$('[data-cancel]', box).forEach(btn => (btn.onclick = () => { if (confirm('Hủy lịch này?')) busy(btn, async () => { await api(`/bookings/${btn.dataset.cancel}/cancel`, { method: 'POST', body: {} }); toast('Đã hủy lịch'); loadBookings(); }); }));
  } catch (e) { box.innerHTML = `<p class="mute">${esc(e.message)}</p>`; }
}

function drawAcc() {
  const u = S.user;
  $('#myAcc').innerHTML = `<form id="pfF" class="mini" style="margin:0 0 12px"><input name="name" value="${esc(u.name)}" required minlength="2" maxlength="60" aria-label="Họ tên"><button class="btn sm" type="submit">Lưu tên</button></form>
  <p class="small mute" style="margin:0 0 8px">Tên đăng nhập: <b>${esc(u.username)}</b>${u.email ? ' · ' + esc(u.email) : ''}</p>
  <details><summary>${u.hasPassword ? 'Đổi mật khẩu' : 'Tạo mật khẩu để đăng nhập bằng tên đăng nhập'}</summary><form id="pwF" style="margin-top:8px">${u.hasPassword ? '<label class="fld"><span>Mật khẩu hiện tại</span><input type="password" name="old" autocomplete="current-password" required></label>' : ''}<label class="fld"><span>Mật khẩu mới</span><input type="password" name="password" minlength="6" autocomplete="new-password" required></label><button class="btn sm" type="submit">Lưu mật khẩu</button></form></details>`;
  $('#pfF').onsubmit = e => { e.preventDefault(); busy(e.target.querySelector('button'), async () => { const r = await api('/auth/profile', { method: 'POST', body: { name: e.target.name.value } }); setUser(r.user); toast('Đã lưu tên'); }); };
  $('#pwF').onsubmit = e => { e.preventDefault(); const f = e.target; busy(f.querySelector('button'), async () => { await api('/auth/password', { method: 'POST', body: { old: f.old?.value, password: f.password.value } }); f.reset(); toast('Đã đổi mật khẩu'); }); };
}

async function stamp(code) {
  const msg = $('#qrMsg'); msg.textContent = '';
  try {
    const r = await api('/stamps', { method: 'POST', body: { code } });
    S.stamps = r.stamps; const v = S.byId[r.village];
    msg.textContent = r.already ? `Bạn đã có dấu ${v.name} hôm nay.` : `Đã đóng dấu ${v.name}!`; renderPassport(r.already ? null : r.village);
  } catch (e) { msg.textContent = e.message; msg.style.color = 'var(--son)'; return; }
  msg.style.color = '';
}

export function initPassport() {
  $('#qrGo').onclick = () => { const c = $('#qrCode').value.trim(); if (c) stamp(c); };
  $('#qrCode').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#qrGo').click(); } };
  $('#qrFile').onchange = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    const msg = $('#qrMsg'); msg.textContent = 'Đang đọc mã…'; msg.style.color = '';
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js');
      const bmp = await createImageBitmap(file), k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, c.width, c.height);
      const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      if (!r) { msg.textContent = 'Không đọc được mã trong ảnh. Chụp gần hơn, đủ sáng, hoặc nhập mã in dưới QR.'; msg.style.color = 'var(--son)'; return; }
      stamp(r.data);
    } catch (x) { msg.textContent = x.message; msg.style.color = 'var(--son)'; }
  };
  document.addEventListener('bookingchange', () => { if (location.hash === '#ho-chieu' && S.user) loadBookings(); });
}
