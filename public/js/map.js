// Bản đồ Google: xin quyền vị trí, xếp làng gần-xa, vẽ đường đi (Google Directions, dự phòng OSRM, dự phòng khung nhúng).
import { $, $$, esc, toast, km as fmtKm, mins, hav } from './util.js';
import { S, STARTS, t, craftName, startName, setStart, startPt, roadKm, sortedByDist } from './state.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let gProm = null, map, mode = '', sel = '', token = 0, line, startMk, mk = {}, ready = false, started = false;

/** Xin vị trí hiện tại. Trả Promise<boolean>; thông báo lỗi ghi vào phần tử msgEl. */
export function geolocate(msgEl) {
  const say = s => { if (msgEl) msgEl.textContent = s; };
  return new Promise(ok => {
    if (!navigator.geolocation) { say('Trình duyệt này không hỗ trợ định vị. Hãy chọn điểm xuất phát thủ công.'); return ok(false); }
    say('Đang xác định vị trí…');
    navigator.geolocation.getCurrentPosition(p => {
      setStart({ name: 'vị trí của bạn', lat: p.coords.latitude, lng: p.coords.longitude, gps: true });
      say(''); ok(true);
    }, e => {
      say(e.code === 1 ? 'Trình duyệt đang chặn vị trí của trang này. Bấm biểu tượng ổ khóa cạnh địa chỉ, chọn Vị trí, bấm Cho phép rồi thử lại. Hoặc chọn điểm xuất phát thủ công.' : e.code === 3 ? 'Lấy vị trí quá lâu. Hãy thử lại hoặc chọn điểm xuất phát thủ công.' : 'Chưa xác định được vị trí của bạn. Hãy chọn điểm xuất phát thủ công.');
      ok(false);
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
  });
}

function loadGoogle() {
  return (gProm ||= new Promise((ok, no) => {
    window.__gmReady = ok;
    window.gm_authFailure = () => { document.dispatchEvent(new CustomEvent('gmfail')); };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(S.config.mapsKey)}&callback=__gmReady&language=vi&region=VN&v=weekly`;
    s.async = true; s.onerror = () => no(new Error('Không tải được Google Maps')); document.head.append(s);
    setTimeout(() => no(new Error('Google Maps phản hồi quá lâu')), 15000);
  }));
}

const dirUrl = v => `https://www.google.com/maps/dir/?api=1&origin=${startPt().join(',')}&destination=${v.lat},${v.lng}&travelmode=driving`;

function selects() {
  const opts = STARTS.map((s, i) => `<option value="${i}">${esc(startName(s[0]))}</option>`).join('') + (S.start.gps ? `<option value="gps">${esc(startName('vị trí của bạn'))}</option>` : '');
  const val = S.start.gps ? 'gps' : String(Math.max(0, STARTS.findIndex(s => s[0] === S.start.name)));
  for (const el of [$('#start'), $('#qtStart')]) if (el) { el.innerHTML = opts; el.value = val; }
}
const onPick = e => { const v = e.target.value; if (v === 'gps') return; const s = STARTS[+v]; setStart({ name: s[0], lat: s[1], lng: s[2], gps: false }); };

function renderNear() {
  $('#near').innerHTML = sortedByDist().map((v, i) => `<li><button data-sel="${v.id}" aria-current="${v.id === sel}" type="button"><span class="n">${i + 1}</span><span><b>${esc(v.name)}</b><br><span class="small mute">${esc(craftName(v))}</span></span><span class="d">${fmtKm(roadKm(v))}</span></button><button class="det" data-open="${v.id}" type="button">Chi tiết</button></li>`).join('');
}

function setGate(open) { $('#mapGate').classList.toggle('off', !open); }

async function setup() {
  if (ready) return; ready = true;
  if (S.config.mapsKey) {
    try {
      await loadGoogle();
      map = new google.maps.Map($('#gmap'), { center: { lat: 20.99, lng: 105.85 }, zoom: 9, mapTypeControl: false, streetViewControl: false, gestureHandling: 'cooperative', clickableIcons: false });
      mode = 'google';
      for (const v of S.villages) {
        const m = new google.maps.Marker({ map, position: { lat: v.lat, lng: v.lng }, title: `${v.name}: ${v.craft}`, icon: pinIcon(false) });
        m.addListener('click', () => select(v.id)); mk[v.id] = m;
      }
      document.addEventListener('gmfail', toEmbed, { once: true });
      drawStart(); fit();
    } catch { toEmbed(); }
  } else toEmbed();
  if (sel) select(sel, true);
}
const pinIcon = on => ({ path: google.maps.SymbolPath.CIRCLE, scale: on ? 12 : 8, fillColor: on ? '#1f3f8f' : '#c8322b', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2.5 });

function toEmbed() {
  mode = 'embed'; $('#gmap').innerHTML = '';
  const f = document.createElement('iframe'); f.id = 'gframe'; f.title = 'Bản đồ Google'; f.loading = 'lazy'; f.referrerPolicy = 'no-referrer-when-downgrade'; f.setAttribute('allowfullscreen', '');
  $('#gmap').append(f); embedUpdate();
}
function embedUpdate() {
  const f = $('#gframe'); if (!f) return; const v = S.byId[sel];
  f.src = v ? `https://maps.google.com/maps?saddr=${startPt().join(',')}&daddr=${v.lat},${v.lng}&dirflg=d&hl=vi&output=embed` : `https://maps.google.com/maps?q=${startPt().join(',')}&z=10&hl=vi&output=embed`;
}

function drawStart() {
  if (mode !== 'google') return; const p = { lat: S.start.lat, lng: S.start.lng };
  if (startMk) startMk.setPosition(p); else startMk = new google.maps.Marker({ map, position: p, title: 'Điểm xuất phát', zIndex: 9, icon: { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: '#2f7de1', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 } });
}
function fit(extra) {
  if (mode !== 'google') return; const b = new google.maps.LatLngBounds(); b.extend({ lat: S.start.lat, lng: S.start.lng });
  if (extra) extra.forEach(p => b.extend(p)); else S.villages.forEach(v => b.extend({ lat: v.lat, lng: v.lng }));
  map.fitBounds(b, 50);
}

async function osrm(a, b) {
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(9000) });
  const j = await r.json(); const rt = j.routes?.[0]; if (!rt) throw 0;
  return { path: rt.geometry.coordinates.map(c => [c[1], c[0]]), dist: rt.distance, dur: rt.duration, src: 'OpenStreetMap' };
}

async function routeTo(v) {
  const my = ++token, a = startPt(), b = [v.lat, v.lng]; let res = null;
  $('#routeBox').innerHTML = `<b>${esc(v.name)}</b><div class="small mute">Đang tìm đường…</div>`;
  if (mode === 'google') {
    try {
      const r = await new Promise((ok, no) => new google.maps.DirectionsService().route({ origin: { lat: a[0], lng: a[1] }, destination: { lat: b[0], lng: b[1] }, travelMode: 'DRIVING', region: 'vn' }, (x, s) => (s === 'OK' ? ok(x) : no(s))));
      const leg = r.routes[0].legs[0];
      res = { path: r.routes[0].overview_path.map(p => [p.lat(), p.lng()]), dist: leg.distance.value, dur: leg.duration.value, src: 'Google Maps' };
    } catch {}
  }
  if (!res) { try { res = await osrm(a, b); } catch {} }
  if (my !== token) return;
  const est = !res; if (est) { const d = hav(a, b) * 1300; res = { path: [a, b], dist: d, dur: d / 8.3, src: '' }; }
  $('#routeBox').innerHTML = `<b>${esc(v.name)}</b><div class="small mute">Từ ${esc(startName(S.start.name))}</div><div class="big">${mins(Math.max(1, Math.round(res.dur / 60)))}</div><div>${fmtKm(res.dist / 1000)} đi ô tô${est ? ' (ước tính theo đường chim bay, chưa có dữ liệu đường)' : res.src ? ` · ${esc(res.src)}` : ''}</div>
  <div class="go"><a class="btn sm" href="${esc(dirUrl(v))}" target="_blank" rel="noopener">Mở Google Maps để chỉ đường</a><button class="btn sm ghost" data-open="${v.id}" type="button">Chi tiết làng</button></div>`;
  if (mode === 'google') draw(res.path); else embedUpdate();
}

function draw(path) {
  line?.setMap(null); const ll = path.map(p => ({ lat: p[0], lng: p[1] }));
  line = new google.maps.Polyline({ map, path: reduce ? ll : [], strokeColor: '#c8322b', strokeOpacity: .92, strokeWeight: 5, zIndex: 5 });
  fit(ll);
  if (reduce) return;
  const t0 = performance.now(), n = ll.length, my = token;
  const step = now => { if (my !== token) return; const k = Math.max(2, Math.ceil(n * Math.min(1, (now - t0) / 1000))); line.setPath(ll.slice(0, k)); if (k < n) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

export async function select(id, quiet) {
  const v = S.byId[id]; if (!v) return; sel = id;
  $$('#near [data-sel]').forEach(b => b.setAttribute('aria-current', b.dataset.sel === id));
  for (const [k, m] of Object.entries(mk)) m.setIcon(pinIcon(k === id));
  if (!ready) return;
  await routeTo(v);
}

/** Cuộn tới bản đồ và vẽ đường đi tới một làng (dùng cho nút "Trên bản đồ"). */
export function showRoute(id) {
  sel = id; if ($('#dlg').open) $('#dlg').close();
  if (document.documentElement.dataset.view !== 'home') location.hash = '#ban-do';
  else $('#ban-do').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  setup().then(() => select(id));
  if (!started) askGateIfNeeded();
}

async function askGateIfNeeded() {
  started = true;
  try {
    const p = await navigator.permissions?.query({ name: 'geolocation' });
    if (p?.state === 'granted') { setGate(false); geolocate($('#geoMsg')); return; }
    if (p?.state === 'denied') { $('#gateMsg').textContent = 'Trình duyệt đang chặn vị trí của trang này. Bấm biểu tượng ổ khóa cạnh địa chỉ, chọn Vị trí, Cho phép rồi tải lại; hoặc chọn điểm xuất phát thủ công.'; }
  } catch {}
}

export function initMap() {
  selects(); renderNear();
  $('#start').addEventListener('change', onPick);
  $('#geoAllow').onclick = async () => { const ok = await geolocate($('#gateMsg')); if (ok) { setGate(false); started = true; } };
  $('#geoSkip').onclick = () => { setGate(false); started = true; };
  $('#geoBtn').onclick = () => geolocate($('#geoMsg'));
  $('#near').addEventListener('click', e => { const b = e.target.closest('[data-sel]'); if (b) { setup().then(() => select(b.dataset.sel)); } });
  $('#stkB').addEventListener('click', e => showRoute(e.currentTarget.dataset.village));
  document.addEventListener('startchange', () => { selects(); renderNear(); drawStart(); if (sel) { select(sel); } else fit(); });
  if (S.start.gps) setGate(false); // đã từng cho phép vị trí
  askGateIfNeeded();
  const sec = $('#ban-do');
  new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); setup(); } }, { rootMargin: '500px' }).observe(sec);
}
