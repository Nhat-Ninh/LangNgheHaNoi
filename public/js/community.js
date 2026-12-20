// Cộng đồng: bài chia sẻ (ảnh, thích, bình luận) và đánh giá làng nghề.
import { $, $$, esc, api, busy, toast, when, stars, compress } from './util.js';
import { S } from './state.js';
import { art } from './art.js';

let tab = 'posts', img = '';
const need = async () => { if (S.user) return true; const { askLogin } = await import('./account.js'); return askLogin(); };
const vsel = () => `<label class="fld"><span>Làng</span><select name="village">${S.villages.map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join('')}</select></label>`;

function drawForm() {
  const f = $('#cdForm');
  if (tab === 'posts') {
    img = '';
    f.innerHTML = `<h3>Chia sẻ chuyến đi</h3><form id="poF">${vsel()}<label class="fld"><span>Nội dung</span><textarea name="text" required minlength="2" maxlength="1000" placeholder="Bạn đã thử gì, mua gì, đi đường nào?"></textarea></label>
    <label class="btn sm ghost" style="cursor:pointer;width:100%">Thêm ảnh<input type="file" accept="image/*" id="poImg" hidden></label><div id="poPrev" style="margin:8px 0"></div><button class="btn sm" type="submit" style="width:100%">Đăng bài</button></form>`;
    $('#poImg').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { img = await compress(file, 900, .7); $('#poPrev').innerHTML = `<img src="${img}" alt="Ảnh xem trước" style="max-width:100%;border-radius:10px">`; } catch (x) { toast(x.message, true); } };
    $('#poF').onsubmit = async e => { e.preventDefault(); if (!(await need())) return; const x = e.target; busy(x.querySelector('[type=submit]'), async () => { await api('/posts', { method: 'POST', body: { village: x.village.value, text: x.text.value, img } }); toast('Đã đăng bài'); x.reset(); img = ''; $('#poPrev').innerHTML = ''; renderPosts(); }); };
  } else {
    f.innerHTML = `<h3>Viết đánh giá</h3><form id="rvF2">${vsel()}<label class="fld"><span>Số sao</span><select name="stars">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${n} sao</option>`).join('')}</select></label><label class="fld"><span>Nhận xét</span><textarea name="text" required minlength="2" maxlength="600"></textarea></label><button class="btn sm" type="submit" style="width:100%">Gửi đánh giá</button></form>`;
    $('#rvF2').onsubmit = async e => { e.preventDefault(); if (!(await need())) return; const x = e.target; busy(x.querySelector('[type=submit]'), async () => { await api('/reviews', { method: 'POST', body: { village: x.village.value, stars: +x.stars.value, text: x.text.value } }); toast('Đã gửi đánh giá'); x.text.value = ''; const b = await api('/bootstrap'); S.ratings = b.ratings; renderReviews(); }); };
  }
}

async function renderPosts() {
  $('#rsum').hidden = true; const box = $('#cdList'); box.innerHTML = '<div class="skel"></div>';
  try {
    const { posts } = await api('/posts');
    box.innerHTML = posts.map(p => `<article class="item post" data-p="${p.id}"><div class="h"><b>${esc(p.name)}</b><span class="small mute">${esc(S.byId[p.village]?.name || '')} · ${when(p.at)}</span></div><p class="txt">${esc(p.text)}</p>${p.img ? `<img src="${esc(p.img)}" alt="Ảnh trong bài của ${esc(p.name)}" loading="lazy">` : ''}
    <div class="acts2"><button class="like" aria-pressed="${p.liked}" data-like="${p.id}" type="button">${p.liked ? '♥' : '♡'} <span>${p.likes}</span></button>${S.user && (S.user.id === p.uid || S.user.role === 'admin') ? `<button class="btn sm ghost" data-del="${p.id}" type="button">Xóa</button>` : ''}</div>
    ${p.comments.map(c => `<div class="rep"><b>${esc(c.name)}</b> <span class="small mute">${when(c.at)}</span><br>${esc(c.text)}</div>`).join('')}
    <form class="mini" data-cm="${p.id}"><input name="text" placeholder="Viết bình luận" maxlength="300" required aria-label="Bình luận"><button class="btn sm ghost" type="submit">Gửi</button></form></article>`).join('') || '<div class="empty">Chưa có bài nào. Hãy là người đầu tiên chia sẻ chuyến đi.</div>';
  } catch (e) { box.innerHTML = `<p class="mute">${esc(e.message)}</p>`; }
}

async function renderReviews() {
  const sum = $('#rsum'); sum.hidden = false;
  sum.innerHTML = S.villages.filter(v => S.ratings[v.id]).map(v => `<div><b>${esc(v.name)}</b><span class="stars">★ ${S.ratings[v.id].avg}</span> <span class="small mute">(${S.ratings[v.id].n})</span></div>`).join('') || '<div class="small mute">Chưa có đánh giá nào.</div>';
  const box = $('#cdList'); box.innerHTML = '<div class="skel"></div>';
  try {
    const { reviews } = await api('/reviews');
    box.innerHTML = reviews.map(r => `<div class="item"><div class="h"><b>${esc(r.name)} · ${esc(S.byId[r.village]?.name || '')}</b><span class="stars" aria-label="${r.stars} sao">${stars(r.stars)}</span></div><p style="margin:6px 0 0">${esc(r.text)}</p>${r.reply ? `<div class="rep"><b>Phản hồi của ban quản trị:</b> ${esc(r.reply)}</div>` : ''}<div class="small mute">${when(r.at)}</div></div>`).join('') || '<div class="empty">Chưa có đánh giá nào.</div>';
  } catch (e) { box.innerHTML = `<p class="mute">${esc(e.message)}</p>`; }
}

export function renderCommunity() { drawForm(); tab === 'posts' ? renderPosts() : renderReviews(); }

export function initCommunity() {
  $$('[data-ct]').forEach(b => (b.onclick = () => { tab = b.dataset.ct; $$('[data-ct]').forEach(x => x.setAttribute('aria-selected', x === b)); renderCommunity(); }));
  $('#cdList').addEventListener('click', async e => {
    const lk = e.target.closest('[data-like]'), del = e.target.closest('[data-del]');
    if (lk) { if (!(await need())) return; busy(lk, async () => { const r = await api(`/posts/${lk.dataset.like}/like`, { method: 'POST', body: {} }); lk.setAttribute('aria-pressed', r.liked); lk.firstChild.textContent = r.liked ? '♥ ' : '♡ '; lk.lastElementChild.textContent = r.likes; lk.classList.remove('pop'); void lk.offsetWidth; lk.classList.add('pop'); }); }
    if (del && confirm('Xóa bài viết này?')) busy(del, async () => { await api('/posts/' + del.dataset.del, { method: 'DELETE' }); renderPosts(); });
  });
  $('#cdList').addEventListener('submit', async e => {
    const f = e.target.closest('[data-cm]'); if (!f) return; e.preventDefault(); if (!(await need())) return;
    busy(f.querySelector('button'), async () => { await api(`/posts/${f.dataset.cm}/comments`, { method: 'POST', body: { text: f.text.value } }); renderPosts(); });
  });
  document.addEventListener('userchange', () => { if (document.documentElement.dataset.view === 'cong-dong') renderCommunity(); });
}
