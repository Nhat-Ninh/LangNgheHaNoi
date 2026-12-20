// Trang chủ: danh sách làng, bảng trải nghiệm, sản phẩm, ảnh, địa danh, nguồn, đĩa men lam.
import { $, $$, esc, vnd, km as fmtKm, mins } from './util.js';
import { S, t, craftName, startName, roadKm, driveMin, sortedByDist, workshopsOf, profileOf, productsOf, coverOf, fromPrice, wsName } from './state.js';
import { art } from './art.js';

const hue = i => `hsl(${(i * 31 + 205) % 360} 42% 46%)`;
const search = (v, where) => where === 'pin' ? `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(v.name + ' làng nghề ' + v.craft)}` : `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(v.name + ' làng nghề Hà Nội ' + v.craft)}`;
export const searchLinks = search;

export function hydrateArt() {
  $$('[data-art]').forEach(el => { el.innerHTML = art(el.dataset.art); });
  $('#strip').innerHTML = S.villages.map(v => `<span title="${esc(v.name)}: ${esc(craftName(v))}">${art(v.id)}</span>`).join('');
  // Đĩa men lam: 12 biểu tượng nghề xếp quanh vành đĩa, vành quay rất chậm.
  const n = S.villages.length, R = 218;
  const items = S.villages.map((v, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, x = 300 + Math.cos(a) * R - 34, y = 300 + Math.sin(a) * R - 27;
    return `<svg x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="68" height="54" viewBox="0 0 200 160">${art(v.id).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`;
  }).join('');
  $('#plate').innerHTML = `<defs><radialGradient id="pl" cx=".4" cy=".35"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e8eefb"/></radialGradient></defs>
    <circle cx="300" cy="300" r="292" fill="url(#pl)" stroke="#1f3f8f" stroke-width="6"/><circle cx="300" cy="300" r="270" fill="none" stroke="#1f3f8f" stroke-width="2"/>
    <g class="ring">${items}</g><circle cx="300" cy="300" r="150" fill="none" stroke="#1f3f8f" stroke-width="2" stroke-dasharray="3 9"/>
    <path d="M220 300c30-60 70 40 100-10s60 30 60 30" stroke="#1f3f8f" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="360" cy="236" r="17" fill="#c8322b"/>`;
}

/* ---------- Thẻ làng ---------- */
let expanded = false, craftF = '', q = '';
export function renderVillages() {
  const crafts = [...new Set(S.villages.map(v => v.craftGroup))];
  $('#craftF').innerHTML = `<button class="chip" aria-pressed="${!craftF}" data-cf="">Tất cả nghề</button>` + crafts.map(c => `<button class="chip" aria-pressed="${craftF === c}" data-cf="${esc(c)}">${esc(c)}</button>`).join('');
  let list = sortedByDist();
  const filtering = q || craftF;
  if (q) { const n = q.toLowerCase(); list = list.filter(v => (v.name + ' ' + v.craft + ' ' + v.craftGroup).toLowerCase().includes(n)); }
  if (craftF) list = list.filter(v => v.craftGroup === craftF);
  const shown = filtering || expanded ? list : list.slice(0, 6);
  $('#moreV').hidden = !!filtering;
  $('#moreV').textContent = expanded ? t('less6', 'Chỉ xem 6 làng gần nhất') : t('more12', 'Xem cả 12 làng');
  $('#vgrid').innerHTML = shown.length ? shown.map((v, i) => card(v, i)).join('') : `<div class="empty" style="grid-column:1/-1">Không có làng nào khớp "${esc(q)}". Thử từ khóa ngắn hơn, ví dụ "gốm" hoặc "lụa".</div>`;
  const near = sortedByDist()[0];
  $('#stkT').textContent = `${near.name} · ${craftName(near)}`;
  $('#stkS').textContent = `${t('distFrom', 'Khoảng {k} từ {s}', { k: fmtKm(roadKm(near)), s: startName(S.start.name) })}`;
  $('#stkB').dataset.village = near.id;
}

function card(v, i) {
  const km = roadKm(v), cover = coverOf(v), r = S.ratings[v.id], p = fromPrice(v.id), prof = profileOf(v.id);
  const pic = cover ? `<img src="${esc(cover.src || cover)}" alt="${esc(cover.caption || v.name)}" loading="lazy" decoding="async" width="${cover.w || 900}" height="${cover.h || 600}">${cover.author ? `<span class="cr">© ${esc(cover.author)} · ${esc(cover.license)}</span>` : ''}` : art(v.id);
  return `<article class="card" style="--i:${i};--t:${hue(S.villages.indexOf(v))}"><div class="pic">${pic}<span class="tag">${esc(craftName(v))}</span>${r ? `<span class="rate">★ ${r.avg} (${r.n})</span>` : ''}</div>
  <div class="body"><div class="toprow"><h3 style="margin:0">${esc(v.name)}</h3><span class="km">${fmtKm(km)}</span></div>
  <ul class="meta"><li><b>${esc(t('drive', 'Đi xe:'))}</b> ${esc(t('driveVal', 'khoảng {m} phút từ {s}', { m: driveMin(km), s: startName(S.start.name) }))}</li>
  <li><b>${esc(t('addr', 'Địa chỉ:'))}</b> ${esc(v.newCommune)}${prof?.address ? ', ' + esc(prof.address) : ''}</li>
  <li><b>${esc(t('forGuests', 'Trải nghiệm:'))}</b> ${p ? esc(t('fromPrice', 'từ {p}', { p: vnd(p) })) : esc(t('noWs', 'Tham quan, xem làm nghề'))}</li></ul>
  <div class="acts"><button class="btn sm" data-open="${v.id}" type="button">${esc(t('details', 'Xem chi tiết').replace(' →', ''))}</button><button class="btn sm ghost" data-route="${v.id}" type="button">${esc(t('onMap', 'Trên bản đồ'))}</button></div></div></article>`;
}

/* ---------- Bảng trải nghiệm, thời điểm, địa danh ---------- */
export function renderTables() {
  const rows = [];
  for (const v of sortedByDist()) {
    const ws = workshopsOf(v.id);
    if (!ws.length) { rows.push(`<tr><td data-l="Làng"><b>${esc(v.name)}</b></td><td data-l="Buổi" colspan="3" class="mute">${esc(t('noWs', 'Tham quan, xem làm nghề'))}</td></tr>`); continue; }
    ws.forEach((w, i) => rows.push(`<tr><td data-l="Làng">${i ? '' : `<b>${esc(v.name)}</b>`}</td><td data-l="Buổi"><button class="btn sm ghost" data-book="${v.id}|${esc(w.id)}" type="button">${esc(wsName(v.id, w._i ?? i, w.name))}</button></td>
      <td data-l="Thời lượng">${w.duration} ${esc(t('min', 'phút'))}</td><td data-l="Giá"><b>${vnd(w.price)}</b> <span class="badge ${w.est ? 'wait' : 'ok'}">${esc(w.est ? t('est', 'dự kiến') : t('upd', 'cơ sở đặt'))}</span></td></tr>`));
  }
  $('#xpT').innerHTML = rows.join('');
  $('#whenL').innerHTML = sortedByDist().filter(v => v.bestTime).map(v => `<li><b>${esc(v.name)}</b>${esc(v.bestTime)}</li>`).join('');
  $('#ddT').innerHTML = S.villages.map(v => `<tr><td data-l="Làng"><b>${esc(v.name)}</b></td><td data-l="Nghề">${esc(v.craft)}</td><td data-l="Trước 7/2025">${esc(v.oldDistrict)}</td><td data-l="Nay thuộc">${esc(v.newCommune)}${v.newCommuneSource ? ` <a href="${esc(v.newCommuneSource)}" target="_blank" rel="noopener" aria-label="Nguồn địa danh ${esc(v.name)}">nguồn</a>` : ''}</td></tr>`).join('');
}

/* ---------- Sản phẩm ---------- */
let pv = '', pc = '';
export function renderProducts() {
  const cats = new Set(), all = [];
  for (const g of S.products) {
    const v = S.byId[g.villageId]; if (!v) continue;
    for (const p of productsOf(g.villageId)) { all.push({ v, g, p }); if (p.category) cats.add(p.category); }
  }
  if (!$('#pv').options[1]) $('#pv').insertAdjacentHTML('beforeend', S.villages.map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join(''));
  const cv = $('#pc').value; $('#pc').innerHTML = '<option value="">Tất cả loại</option>' + [...cats].sort().map(c => `<option>${esc(c)}</option>`).join(''); $('#pc').value = cv;
  const list = all.filter(x => (!pv || x.v.id === pv) && (!pc || x.p.category === pc));
  $('#pcount').textContent = `${list.length} sản phẩm`;
  $('#pgrid').innerHTML = list.map(({ v, g, p }) => {
    const price = p.priceRange || p.price, rows = [['Chất liệu', p.material], ['Cách làm', p.technique], ['Đặc điểm', p.features || p.desc], ['Bảo quản', p.care], ['Làm quà', p.giftFit]].filter(r => r[1]);
    const buy = (g.whereToBuy || []).slice(0, 3).map(b => `<a href="${esc(b.url || '#')}" target="_blank" rel="noopener">${esc(b.name || b.where || 'Nơi mua')}</a>`).join('');
    return `<article class="prod"><div class="head">${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy" width="68" height="56">` : art(v.id)}<div><div class="vill">${esc(v.name)}${p.category ? ' · ' + esc(p.category) : ''}</div><b>${esc(p.name)}</b></div></div>
    <div class="price">${price ? esc(price) : '<span class="mute" style="font-weight:500">Chưa có giá đáng tin cậy, hãy hỏi cơ sở</span>'}${p.priceSource ? ` <a class="small" href="${esc(p.priceSource)}" target="_blank" rel="noopener">nguồn giá</a>` : ''}</div>
    <dl class="kv">${rows.map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl>${buy ? `<div class="buy">${buy}</div>` : ''}</article>`;
  }).join('') || '<div class="empty">Chưa có sản phẩm nào khớp bộ lọc.</div>';
}

/* ---------- Ảnh và nguồn ---------- */
export function renderPhotos() {
  const figs = [];
  for (const v of S.villages) for (const p of S.photos[v.id] || []) figs.push(`<figure><img src="${esc(p.src)}" width="${p.w}" height="${p.h}" loading="lazy" decoding="async" alt="${esc(p.caption)}"><figcaption>${esc(p.caption)}<small>${esc(v.name)} · ${esc(p.kind)} · ${esc(p.author)} · <a href="${esc(p.licenseUrl)}" target="_blank" rel="noopener">${esc(p.license)}</a> · <a href="${esc(p.page)}" target="_blank" rel="noopener">trang gốc</a></small></figcaption></figure>`);
  $('#gal').innerHTML = figs.join('') || '<div class="empty">Chưa có ảnh nào.</div>';
  $('#photoSrc').innerHTML = S.villages.map(v => `<div class="panel" style="margin:0"><b>${esc(v.name)}</b><div class="small mute">${S.photos[v.id]?.length ? S.photos[v.id].length + ' ảnh có giấy phép trên trang' : 'Chưa có ảnh tự do, trang dùng tranh minh họa'}</div>
    <div class="acts2"><a class="btn sm ghost" href="${esc(search(v, 'pin'))}" target="_blank" rel="noopener">Pinterest</a><a class="btn sm ghost" href="${esc(search(v, 'g'))}" target="_blank" rel="noopener">Google Hình ảnh</a></div></div>`).join('');
}

export function renderRefs() {
  const seen = new Map();
  for (const v of S.villages) for (const s of v.sources || []) if (!seen.has(s.url)) seen.set(s.url, s);
  for (const g of S.products) for (const s of g.sources || []) if (s?.url && !seen.has(s.url)) seen.set(s.url, s);
  $('#refs').innerHTML = [...seen.values()].map(s => `<p><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || s.name || s.url)}</a></p>`).join('');
  $('#drefs').innerHTML = (S.refs.design || []).map(s => `<p><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a><br><span class="small mute">${esc(s.note)}</span></p>`).join('');
}

export function initHome() {
  hydrateArt(); renderVillages(); renderTables(); renderProducts(); renderPhotos(); renderRefs();
  document.addEventListener('startchange', () => { renderVillages(); renderTables(); });
  $('#moreV').addEventListener('click', () => { expanded = !expanded; renderVillages(); });
  $('#q').addEventListener('input', e => { q = e.target.value.trim(); renderVillages(); });
  $('#craftF').addEventListener('click', e => { const b = e.target.closest('[data-cf]'); if (b) { craftF = b.dataset.cf; renderVillages(); } });
  $('#pv').addEventListener('change', e => { pv = e.target.value; renderProducts(); });
  $('#pc').addEventListener('change', e => { pc = e.target.value; renderProducts(); });
}
export const refreshHome = () => { renderVillages(); renderTables(); renderProducts(); renderPhotos(); };
