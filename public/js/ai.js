// Trợ lý AI: gọi Gemini qua máy chủ (khóa API không lộ ra trình duyệt); nếu chưa bật thì dùng trợ lý quy tắc chạy ngay trên trang.
import { $, esc, api, vnd, toast, km as fmtKm } from './util.js';
import { S, t, NEEDS, craftName, roadKm, driveMin, sortedByDist, workshopsOf, fromPrice, startName } from './state.js';

const hist = []; let inited = false, busyAI = false;
const SUGG = ['Cuối tuần đi nửa ngày, nên đến làng nào?', 'Đi cùng con nhỏ thì làng nào hợp?', 'Muốn mua quà, nên ghé đâu?', 'Làng nào gần tôi nhất?', 'Trải nghiệm làm gốm giá bao nhiêu?'];

const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

/** Trợ lý quy tắc: trả lời bằng dữ liệu có sẵn khi Gemini chưa bật hoặc đang lỗi. */
function localAI(q) {
  const n = norm(q), near = sortedByDist(), acts = [];
  const hit = S.villages.filter(v => n.includes(norm(v.name)) || n.includes(norm(v.name.replace(/^Làng /, ''))) || n.includes(norm(v.craft)));
  const lines = vs => vs.map(v => `• ${v.name} (${craftName(v)}): ${fmtKm(roadKm(v))}, khoảng ${driveMin(roadKm(v))} phút xe${fromPrice(v.id) ? ', trải nghiệm từ ' + vnd(fromPrice(v.id)) : ''}`).join('\n');
  const wantBook = /dat lich|dat cho|book|reserve/.test(n), wantRoute = /duong di|chi duong|di the nao|route|how to get/.test(n);
  if (hit.length) {
    const v = hit[0], ws = workshopsOf(v.id);
    acts.push({ type: 'show_village', villageId: v.id }); if (wantRoute) acts.push({ type: 'show_route', villageId: v.id });
    if (wantBook && ws.length) acts.push({ type: 'open_booking', villageId: v.id, workshopId: ws[0].id });
    return { text: `${v.name} làm nghề ${craftName(v).toLowerCase()}, ở ${v.newCommune}, cách ${startName(S.start.name)} khoảng ${fmtKm(roadKm(v))} (${driveMin(roadKm(v))} phút xe).\n${v.summary}\n${ws.length ? 'Buổi trải nghiệm:\n' + ws.map(w => `• ${w.name}: ${vnd(w.price)}/khách, ${w.duration} phút${w.est ? ' (giá dự kiến)' : ''}`).join('\n') : 'Làng này chưa nhận đặt lịch trực tuyến.'}`, actions: acts };
  }
  for (const [key, label, ids] of NEEDS) {
    const rx = { kid: /tre|con nho|em be|gia dinh|kid|child/, half: /nua ngay|half|ngan|nhanh/, gift: /qua|mua|souvenir|gift/, photo: /chup|anh dep|photo|song ao/ }[key];
    if (rx.test(n)) { const vs = near.filter(v => ids.includes(v.id)).slice(0, 3); vs.forEach(v => acts.push({ type: 'show_village', villageId: v.id })); return { text: `Gợi ý cho nhu cầu "${label}", xếp từ gần đến xa:\n${lines(vs)}`, actions: acts }; }
  }
  if (/gia|bao nhieu|price|cost|phi/.test(n)) { const vs = near.filter(v => fromPrice(v.id)).slice(0, 5); return { text: `Giá trải nghiệm thấp nhất mỗi làng (giá dự kiến, hãy hỏi lại cơ sở):\n${lines(vs)}`, actions: [] }; }
  if (/gan|near|close|nearest/.test(n) || wantRoute) { const vs = near.slice(0, 3); vs.forEach(v => acts.push({ type: 'show_route', villageId: v.id })); return { text: `Ba làng gần ${startName(S.start.name)} nhất:\n${lines(vs)}`, actions: acts }; }
  const vs = near.slice(0, 3); vs.forEach(v => acts.push({ type: 'show_village', villageId: v.id }));
  return { text: `Mình có thông tin 12 làng nghề quanh Hà Nội. Bạn có thể hỏi theo tên làng, theo nghề (gốm, lụa, nón…), theo nhu cầu (có trẻ nhỏ, mua quà, nửa ngày) hoặc nhờ đặt lịch. Ba làng gần bạn nhất:\n${lines(vs)}`, actions: acts };
}

function bubble(role, text, actions = []) {
  const m = document.createElement('div'); m.className = 'msg ' + (role === 'user' ? 'u' : 'a');
  m.textContent = text;
  if (actions.length) {
    const box = document.createElement('div'); box.className = 'acts';
    for (const a of actions) {
      const v = S.byId[a.villageId]; if (!v) continue;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm ghost';
      b.textContent = a.type === 'open_booking' ? `Đặt lịch ở ${v.name}` : a.type === 'show_route' ? `Đường đi tới ${v.name}` : `Xem ${v.name}`;
      b.onclick = async () => {
        if (a.type === 'open_booking') (await import('./detail.js')).openBooking(a.villageId, a.workshopId, { date: a.date, guests: a.guests });
        else if (a.type === 'show_route') (await import('./map.js')).showRoute(a.villageId);
        else (await import('./detail.js')).openVillage(a.villageId);
      };
      box.append(b);
    }
    m.append(box);
  }
  $('#msgs').append(m); $('#msgs').scrollTop = 1e6; return m;
}

async function send(text) {
  text = text.trim(); if (!text || busyAI) return; busyAI = true;
  bubble('user', text); hist.push({ role: 'user', content: text });
  const typing = bubble('assistant', ''); typing.classList.add('typing'); typing.setAttribute('aria-label', 'Trợ lý đang soạn câu trả lời');
  let res, note = '';
  if (S.config.ai) {
    try { res = await api('/chat', { method: 'POST', body: { messages: hist, lang: S.lang, start: { lat: S.start.lat, lng: S.start.lng, name: startName(S.start.name) } } }); }
    catch (e) { if (e.code !== 'ai_disabled') note = `\n\n(${e.message} Đây là câu trả lời từ dữ liệu có sẵn trên trang.)`; }
  }
  res ||= localAI(text);
  typing.remove(); bubble('assistant', res.text + note, res.actions);
  hist.push({ role: 'assistant', content: res.text }); if (hist.length > 12) hist.splice(0, 2);
  busyAI = false;
}

export function initAI() {
  if (!inited) {
    inited = true;
    $('#aiMode').textContent = S.config.ai ? 'Gemini · trả lời dựa trên dữ liệu làng nghề của trang' : 'Chế độ ngoại tuyến: trả lời từ dữ liệu có sẵn (chưa bật Gemini)';
    $('#sugg').innerHTML = SUGG.map(s => `<button class="chip" type="button">${esc(s)}</button>`).join('');
    $('#sugg').onclick = e => { const b = e.target.closest('.chip'); if (b) send(b.textContent); };
    $('#aiForm').onsubmit = e => { e.preventDefault(); const i = $('#aiIn'); const v = i.value; i.value = ''; send(v); };
    bubble('assistant', `Chào bạn, mình là trợ lý LÀNG KỂ. Điểm xuất phát hiện tại: ${startName(S.start.name)}. Hãy hỏi mình chọn làng, ghép lịch trình hoặc đặt lịch trải nghiệm nhé.`);
  }
  setTimeout(() => $('#aiIn').focus({ preventScroll: true }), 50);
}
export const askAbout = q => { location.hash = '#tro-ly'; setTimeout(() => { initAI(); send(q); }, 120); };
