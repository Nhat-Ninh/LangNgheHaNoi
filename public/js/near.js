// Trang "Quanh tôi": sơ đồ rađa các làng quanh điểm xuất phát, lọc theo bán kính, nghề yêu thích và nhu cầu.
import { $, esc, km as fmtKm } from './util.js';
import { S, STARTS, NEEDS, t, craftName, roadKm, driveMin, setStart, startName, sortedByDist, fromPrice, coverOf } from './state.js';
import { geolocate } from './map.js';
import { art } from './art.js';
import { vnd } from './util.js';

const RADII = [[20, 'Dưới 20 km'], [30, 'Dưới 30 km'], [45, 'Dưới 45 km'], [0, 'Tất cả']];
let radius = 0; const crafts = new Set(); let need = '';

function chips() {
  $('#qtR').innerHTML = RADII.map(([r, l]) => `<button class="chip" aria-pressed="${radius === r}" data-r="${r}" type="button">${l}</button>`).join('');
  const groups = [...new Set(S.villages.map(v => v.craftGroup))];
  $('#qtI').innerHTML = groups.map(g => `<button class="chip" aria-pressed="${crafts.has(g)}" data-i="${esc(g)}" type="button">${esc(g)}</button>`).join('');
  $('#qtN').innerHTML = NEEDS.map(n => `<button class="chip" aria-pressed="${need === n[0]}" data-n="${n[0]}" type="button">${n[1]}</button>`).join('');
}

export function renderNear() {
  chips();
  const sel = $('#qtStart');
  sel.innerHTML = STARTS.map((s, i) => `<option value="${i}">${esc(startName(s[0]))}</option>`).join('') + (S.start.gps ? `<option value="gps">${esc(startName('vị trí của bạn'))}</option>` : '');
  sel.value = S.start.gps ? 'gps' : String(Math.max(0, STARTS.findIndex(s => s[0] === S.start.name)));
  const needSet = need ? NEEDS.find(n => n[0] === need)[2] : null;
  const list = sortedByDist().filter(v => (!radius || roadKm(v) <= radius) && (!crafts.size || crafts.has(v.craftGroup)) && (!needSet || needSet.includes(v.id)));
  $('#qtCount').textContent = list.length ? `${list.length} làng phù hợp` : 'Chưa có làng nào phù hợp';
  $('#qtList').innerHTML = list.map(v => { const c = coverOf(v), p = fromPrice(v.id); return `<article class="item" style="display:grid;grid-template-columns:96px minmax(0,1fr);gap:14px;align-items:center">
    ${c ? `<img src="${esc(c.src || c)}" alt="" loading="lazy" width="96" height="72" style="width:96px;height:72px;object-fit:cover;border-radius:10px">` : `<div style="width:96px;background:var(--tint);border-radius:10px">${art(v.id)}</div>`}
    <div><div class="h"><b>${esc(v.name)}</b><span class="km">${fmtKm(roadKm(v))}</span></div><div class="small mute">${esc(craftName(v))} · khoảng ${driveMin(roadKm(v))} phút xe${p ? ' · trải nghiệm từ ' + vnd(p) : ''}</div>
    <div class="acts2"><button class="btn sm" data-open="${v.id}" type="button">Xem chi tiết</button><button class="btn sm ghost" data-route="${v.id}" type="button">Đường đi</button></div></div></article>`; }).join('') || '<div class="empty">Hãy nới bán kính hoặc bỏ bớt nghề đã chọn.</div>';
  radar(list);
}

function radar(list) {
  const C = 210, maxD = radius || Math.max(20, ...sortedByDist().map(roadKm)), scale = 170 / maxD, lat0 = S.start.lat * Math.PI / 180;
  const step = maxD <= 25 ? 5 : 10, rings = []; for (let r = step; r <= maxD + .01; r += step) rings.push(r);
  const pos = v => { const dx = (v.lng - S.start.lng) * Math.cos(lat0) * 111.32, dy = (v.lat - S.start.lat) * 110.57, m = Math.hypot(dx, dy) || 1, d = roadKm(v); return [C + (dx / m) * d * scale, C - (dy / m) * d * scale]; };
  $('#radar').innerHTML = `<circle cx="${C}" cy="${C}" r="${(maxD * scale).toFixed(1)}" fill="color-mix(in srgb,var(--lam) 7%,transparent)"/>` +
    rings.map(r => `<circle cx="${C}" cy="${C}" r="${(r * scale).toFixed(1)}" fill="none" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 5"/><text x="${C + 4}" y="${(C - r * scale - 3).toFixed(1)}" font-size="10" fill="var(--mute)">${r} km</text>`).join('') +
    `<line x1="${C}" y1="20" x2="${C}" y2="400" stroke="var(--line)"/><line x1="20" y1="${C}" x2="400" y2="${C}" stroke="var(--line)"/><text x="${C - 4}" y="14" font-size="11" fill="var(--mute)">B</text>` +
    (() => { // đặt nhãn tên, dời lên/xuống khi hai nhãn chồng nhau
      const placed = [];
      return list.map((v, i) => {
        const [x, y] = pos(v), right = x < C + 60, name = v.name.replace(/^Làng /, ''), w = name.length * 6.8 + 16;
        const x1 = right ? x + 15 : x - 15 - w, x2 = x1 + w; let dy = 0;
        for (const o of [0, 14, -14, 28, -28, 42]) { if (!placed.some(p => x1 < p.x2 && x2 > p.x1 && Math.abs(y + o - p.y) < 13)) { dy = o; break; } }
        placed.push({ x1, x2, y: y + dy });
        return `<g class="pin" data-open="${v.id}" tabindex="0" role="button" aria-label="${esc(v.name)}, ${fmtKm(roadKm(v))}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="var(--son)" stroke="#fff" stroke-width="2.5"><animate attributeName="r" from="0" to="11" dur=".5s" begin="${(i * .04).toFixed(2)}s" fill="freeze"/></circle><text x="${(x + (right ? 15 : -15)).toFixed(1)}" y="${(y + dy + 4).toFixed(1)}" font-size="12" text-anchor="${right ? 'start' : 'end'}">${esc(name)}</text></g>`;
      }).join('');
    })() +
    `<circle cx="${C}" cy="${C}" r="9" fill="#2f7de1" stroke="#fff" stroke-width="3"/><circle cx="${C}" cy="${C}" r="16" fill="none" stroke="#2f7de1" stroke-width="2" opacity=".5"><animate attributeName="r" values="9;24" dur="2.2s" repeatCount="indefinite"/><animate attributeName="opacity" values=".6;0" dur="2.2s" repeatCount="indefinite"/></circle>`;
}

export function initNear() {
  const on = (id, f) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) f(b); });
  on('#qtR', b => { radius = +b.dataset.r; renderNear(); });
  on('#qtI', b => { const g = b.dataset.i; crafts.has(g) ? crafts.delete(g) : crafts.add(g); renderNear(); });
  on('#qtN', b => { need = need === b.dataset.n ? '' : b.dataset.n; renderNear(); });
  $('#qtGeo').onclick = () => geolocate($('#qtMsg'));
  $('#qtStart').onchange = e => { if (e.target.value === 'gps') return; const s = STARTS[+e.target.value]; setStart({ name: s[0], lat: s[1], lng: s[2], gps: false }); };
  $('#radar').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.target.closest('.pin')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); e.preventDefault(); } });
  document.addEventListener('startchange', () => { if (document.documentElement.dataset.view === 'quanh-toi') renderNear(); });
}
