// Lịch sự kiện: chợ nón làng Chuông tính theo âm lịch + sự kiện do quản trị đăng.
import { $, $$, esc, api, ymd, parseD, pad, dmy } from './util.js';
import { S } from './state.js';
import { lunar } from './lunar.js';

const CHUONG = [4, 10, 14, 20, 24, 30];
const cache = {}; let cur = new Date(); cur.setDate(1); let selDay = '', vf = '';
const lc = new Map(), lunarOf = s => { if (!lc.has(s)) { const d = parseD(s); lc.set(s, lunar(d.getDate(), d.getMonth() + 1, d.getFullYear())); } return lc.get(s); };

function choOn(s) {
  const lu = lunarOf(s); if (!CHUONG.includes(lu[0]) || !S.byId.chuong) return null;
  return { id: 'cho-' + s, village: 'chuong', date: s, time: '04:30', title: 'Phiên chợ nón làng Chuông', desc: `Ngày ${lu[0]}/${lu[1]} âm lịch. Chợ họp từ sáng sớm ở sân đình và thường tan trước 7 giờ (theo VnExpress, VietnamPlus).`, kind: 'cho' };
}

async function monthEvents(first) {
  const key = ymd(first); if (cache[key]) return cache[key];
  const from = ymd(new Date(first.getFullYear(), first.getMonth(), -7)), to = ymd(new Date(first.getFullYear(), first.getMonth() + 1, 8));
  const { events } = await api(`/events?from=${from}&to=${to}`).catch(() => ({ events: S.events }));
  return (cache[key] = events);
}
export const bustEvents = () => { for (const k in cache) delete cache[k]; };

const all = (s, list) => [choOn(s), ...list.filter(e => e.date === s).map(e => ({ ...e, kind: 'cs' }))].filter(e => e && (!vf || e.village === vf));

function item(e) {
  const v = S.byId[e.village];
  return `<article class="item"><div class="h"><b>${esc(e.title)}</b><span class="badge ${e.kind === 'cho' ? 'no' : 'demo'}">${e.kind === 'cho' ? 'Phiên chợ' : 'Sự kiện'}</span></div>
  <div class="small mute">${dmy(e.date)}${e.time ? ' lúc ' + esc(e.time) : ''} · ${esc(v?.name || '')}</div>${e.desc ? `<p style="margin:6px 0 0">${esc(e.desc)}</p>` : ''}
  <div class="acts2"><button class="btn sm ghost" data-open="${e.village}" type="button">Xem làng</button><button class="btn sm ghost" data-route="${e.village}" type="button">Đường đi</button></div></article>`;
}

export async function renderEvents() {
  if (!$('#evV').options[1]) $('#evV').insertAdjacentHTML('beforeend', S.villages.map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join(''));
  const list = await monthEvents(cur), today = ymd(new Date());
  $('#calT').textContent = `Tháng ${cur.getMonth() + 1}/${cur.getFullYear()}`;
  const dow = (cur.getDay() + 6) % 7, s0 = new Date(cur.getFullYear(), cur.getMonth(), 1 - dow);
  let h = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => `<div class="dh">${d}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = new Date(s0.getFullYear(), s0.getMonth(), s0.getDate() + i), s = ymd(d), ev = all(s, list), lu = lunarOf(s);
    h += `<button type="button" data-d="${s}" class="${d.getMonth() !== cur.getMonth() ? 'out' : ''} ${s === today ? 'today' : ''}" aria-pressed="${s === selDay}" aria-label="${d.getDate()}/${d.getMonth() + 1}${ev.length ? ', ' + ev.length + ' sự kiện' : ''}"><span class="d">${d.getDate()}</span><span class="lu">${lu[0] === 1 ? lu[0] + '/' + lu[1] : lu[0]}</span><span class="dots">${ev.map(e => `<i class="${e.kind === 'cho' ? 'c' : ''}"></i>`).join('')}</span></button>`;
  }
  $('#cal').innerHTML = h;
  let ev, title;
  if (selDay) { ev = all(selDay, list); title = `Ngày ${dmy(selDay)} (âm lịch ${lunarOf(selDay)[0]}/${lunarOf(selDay)[1]})`; }
  else {
    ev = []; const now = new Date(); for (let i = 0; i < 60 && ev.length < 12; i++) { const s = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)); ev.push(...all(s, S.events.concat(list.filter(x => !S.events.some(y => y.id === x.id))))); }
    title = 'Sắp diễn ra';
  }
  $('#evT').textContent = title;
  $('#evL').innerHTML = ev.map(item).join('') || '<div class="empty">Không có sự kiện nào trong khoảng này.</div>';
}

export function initEvents() {
  const go = n => { cur = new Date(cur.getFullYear(), cur.getMonth() + n, 1); selDay = ''; renderEvents(); };
  $('#calP').onclick = () => go(-1); $('#calN').onclick = () => go(1);
  $('#cal').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) { selDay = selDay === b.dataset.d ? '' : b.dataset.d; renderEvents(); } });
  $('#evV').onchange = e => { vf = e.target.value; renderEvents(); };
}
