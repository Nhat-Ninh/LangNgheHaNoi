// Khởi động trang: tải dữ liệu, ngôn ngữ, định tuyến theo hash, các sự kiện chung. Các trang con nạp khi cần.
import { $, $$, api, toast, esc } from './util.js';
import { S, LANGS, loadDict, t } from './state.js';
import { initHome, refreshHome } from './home.js';
import { initMap, showRoute } from './map.js';
import { initAcct, renderAcct, setUser, initPassport, renderPassport } from './account.js';

const VIEWS = ['quanh-toi', 'tro-ly', 'ho-chieu', 'su-kien', 'cong-dong', 'quan-tri'];
const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
const inited = {};
const lazy = async (k, mod, init) => { if (!inited[k]) { inited[k] = await import(mod); init?.(inited[k]); } return inited[k]; };

function applyLang() {
  document.documentElement.lang = S.lang;
  $$('[data-i]').forEach(el => {
    el.dataset.vi ??= el.textContent;
    const v = S.dict?.ui?.[el.dataset.i];
    el.textContent = v ? v.replace(/\s*[→↓]$/, '') : el.dataset.vi;
  });
  $('#q').placeholder = S.lang === 'vi' ? 'Tìm làng hoặc nghề: gốm, lụa, nón…' : '…';
  renderAcct();
}

async function setLang(l) {
  S.lang = l; localStorage.setItem('lk-lang', l); S.dict = await loadDict(l);
  $('#langSel').value = l; applyLang(); refreshHome(); document.dispatchEvent(new CustomEvent('langchange'));
}

/* ---------- Định tuyến theo hash ---------- */
async function route() {
  const h = decodeURIComponent(location.hash.slice(1)), view = VIEWS.includes(h) ? h : 'home';
  if (view === 'quan-tri' && S.user?.role !== 'admin') { if (!S.user) { const { askLogin } = await import('./account.js'); askLogin().then(ok => ok && S.user.role === 'admin' ? route() : (location.hash = '#trang-chu')); } else { toast('Chỉ quản trị viên được vào mục này.', true); location.hash = '#trang-chu'; } return; }
  document.documentElement.dataset.view = view;
  $$('[data-view]').forEach(e => (e.hidden = e.dataset.view !== view));
  $$('.nav a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + (view === 'home' ? 'trang-chu' : view)));
  $('#stk').hidden = view !== 'home'; solid();
  if (view === 'home') { const el = h && h !== 'trang-chu' ? document.getElementById(h) : null; el ? el.scrollIntoView() : window.scrollTo(0, 0); return; }
  window.scrollTo(0, 0);
  if (view === 'quanh-toi') { const m = await lazy('near', './near.js', m => m.initNear()); m.renderNear(); }
  if (view === 'tro-ly') (await lazy('ai', './ai.js')).initAI();
  if (view === 'ho-chieu') renderPassport();
  if (view === 'su-kien') { const m = await lazy('ev', './events.js', m => m.initEvents()); m.renderEvents(); }
  if (view === 'cong-dong') { const m = await lazy('cm', './community.js', m => m.initCommunity()); m.renderCommunity(); }
  if (view === 'quan-tri') { const m = await lazy('ad', './admin.js', m => m.initAdmin()); m.renderAdmin(); }
}
const solid = () => $('#top').classList.toggle('solid', scrollY > 60 || document.documentElement.dataset.view !== 'home');

async function refreshUserData() {
  try {
    const b = await api('/bootstrap');
    S.user = b.user; S.biz = b.biz; S.ratings = b.ratings; S.events = b.events; S.interests = new Set(b.interests); S.stamps = b.stamps;
  } catch {}
}

async function boot() {
  const lang = Object.hasOwn(LANGS, S.lang) ? S.lang : 'vi';
  let boot = null;
  const [villages, products, workshops, photos, refs, dict] = await Promise.all([
    json('/data/villages.json'), json('/data/products.json'), json('/data/workshops.json'), json('/data/photos.json'), json('/data/refs.json'), loadDict(lang),
    api('/bootstrap').then(b => (boot = b)).catch(() => null),
  ]);
  Object.assign(S, { villages, byId: Object.fromEntries(villages.map(v => [v.id, v])), products, workshops, photos, refs, dict, lang });
  if (boot) { S.config = boot.config; S.user = boot.user; S.biz = boot.biz; S.ratings = boot.ratings; S.events = boot.events; S.interests = new Set(boot.interests); S.stamps = boot.stamps; S.dbOk = boot.dbOk; }
  $('#langSel').innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''); $('#langSel').value = lang;
  initHome(); initMap(); initAcct(); initPassport(); applyLang();
  document.addEventListener('userchange', async () => { await refreshUserData(); renderAcct(); refreshHome(); if (document.documentElement.dataset.view !== 'home') route(); });
  document.addEventListener('langchange', () => { if (document.documentElement.dataset.view === 'quanh-toi') inited.near?.renderNear(); });
  if (!boot) toast('Chưa kết nối được máy chủ: xem làng nghề vẫn được, đăng nhập và đặt lịch tạm chưa dùng được.', true);
  else if (!S.dbOk) toast('Máy chủ chưa kết nối cơ sở dữ liệu nên đăng nhập và đặt lịch chưa dùng được.', true);
  await route(); document.body.classList.add('ready');
}

/* ---------- Sự kiện dùng chung ---------- */
document.addEventListener('click', async e => {
  const o = e.target.closest('[data-open]'), b = e.target.closest('[data-book]'), r = e.target.closest('[data-route]'), a = e.target.closest('[data-ask]'), pf = e.target.closest('[data-pfilter]');
  if (o) { e.preventDefault(); (await import('./detail.js')).openVillage(o.dataset.open); }
  else if (b) { const [v, w] = b.dataset.book.split('|'); (await import('./detail.js')).openBooking(v, w); }
  else if (r) showRoute(r.dataset.route);
  else if (a) { $('#dlg').close(); (await import('./ai.js')).askAbout(`Cho mình biết thêm về ${S.byId[a.dataset.ask].name}: có gì chơi, giá trải nghiệm và đường đi?`); }
  else if (pf) { e.preventDefault(); $('#dlg').close(); const pv = $('#pv'); pv.value = pf.dataset.pfilter; pv.dispatchEvent(new Event('change')); (location.hash === '#san-pham' ? $('#san-pham').scrollIntoView() : (location.hash = '#san-pham')); }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.pin[data-open]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
$('#langSel').addEventListener('change', e => setLang(e.target.value));
addEventListener('hashchange', route);
addEventListener('scroll', solid, { passive: true });
boot().catch(err => { console.error(err); document.body.insertAdjacentHTML('afterbegin', `<p class="empty" style="margin:90px 20px">Không tải được dữ liệu trang: ${esc(err.message)}. Hãy tải lại trang.</p>`); });
