// Hộp thoại chi tiết làng (thuyết minh, trải nghiệm, ảnh, đánh giá, hỏi cơ sở) và biểu mẫu đặt lịch.
import { $, $$, esc, api, vnd, busy, toast, openDlg, stars, when, dmy, ymd } from './util.js';
import { S, t, story, craftName, roadKm, driveMin, startName, workshopsOf, profileOf, productsOf, coverOf, wsName, fmtKm } from './state.js';
import { art } from './art.js';
import { searchLinks } from './home.js';

const need = async () => { if (S.user) return true; const { askLogin } = await import('./account.js'); return askLogin(); };

/* ---------- Thuyết minh bằng giọng đọc của trình duyệt ---------- */
const VOICE = { vi: 'vi-VN', en: 'en-US', ko: 'ko-KR', ja: 'ja-JP', fr: 'fr-FR', zh: 'zh-CN' };
function speak(text, btn) {
  const ss = window.speechSynthesis;
  if (!ss) return toast(t('noVoice', 'Thiết bị chưa có giọng đọc cho ngôn ngữ này'), true);
  if (ss.speaking) { ss.cancel(); btn.textContent = '▶ ' + t('listen', 'Nghe').replace('▶ ', ''); return; }
  const u = new SpeechSynthesisUtterance(text); u.lang = VOICE[S.lang];
  const v = ss.getVoices().find(x => x.lang.replace('_', '-').startsWith(VOICE[S.lang].slice(0, 2)));
  if (!v && ss.getVoices().length) return toast(t('noVoice', 'Thiết bị chưa có giọng đọc cho ngôn ngữ này'), true);
  if (v) u.voice = v;
  u.onend = u.onerror = () => (btn.textContent = t('listen', '▶ Nghe'));
  btn.textContent = t('stop', '■ Dừng'); ss.speak(u);
}

/* ---------- Chi tiết làng ---------- */
export async function openVillage(id, scroll) {
  const v = S.byId[id]; if (!v) return;
  const km = roadKm(v), cover = coverOf(v), prof = profileOf(id), ws = workshopsOf(id), photos = S.photos[id] || [];
  const tr = S.lang !== 'vi';
  const vi = s => `<span class="vi-t">${esc(s)}</span>`; // chuỗi tiếng Việt có thể dịch bằng AI
  $('#dB').innerHTML = `
  ${cover ? `<img class="hero-img" src="${esc(cover.src || cover)}" alt="${esc(cover.caption || v.name)}" width="${cover.w || 900}" height="${cover.h || 506}">${cover.author ? `<p class="small mute" style="margin:-6px 0 0">${esc(cover.kind === 'minh họa nghề' ? 'Ảnh minh họa nghề: ' : '')}${esc(cover.caption)}. © ${esc(cover.author)}, <a href="${esc(cover.licenseUrl)}" target="_blank" rel="noopener">${esc(cover.license)}</a>, <a href="${esc(cover.page)}" target="_blank" rel="noopener">Wikimedia Commons</a></p>` : ''}` : ''}
  <div class="top2">${cover ? '' : art(id)}<div style="${cover ? 'grid-column:1/-1' : ''}"><h2 id="dT" style="margin:0">${esc(v.name)}</h2><div class="mute">${esc(craftName(v))} · ${esc(v.newCommune)} · ${esc(t('drive', 'Đi xe:'))} ${esc(t('driveVal', 'khoảng {m} phút từ {s}', { m: driveMin(km), s: startName(S.start.name) }))} (${fmtKm(km)})</div></div></div>
  <div class="acts2"><button class="btn sm" data-book="${id}|" type="button">${esc(t('bookBtn', 'Đặt lịch trải nghiệm'))}</button><button class="btn sm ghost" data-route="${id}" type="button">${esc(t('onMap', 'Trên bản đồ'))}</button><button class="btn sm ghost" id="intBtn" type="button" aria-pressed="${S.interests.has(id)}">${esc(S.interests.has(id) ? t('interested', '♥ Đã quan tâm') : t('interest', '♡ Quan tâm'))}</button><button class="btn sm ghost" data-ask="${id}" type="button">${esc(t('askAI', 'Hỏi trợ lý AI'))}</button></div>
  <div><h3>${esc(t('dlg_narr', 'Câu chuyện làng'))} <button class="btn sm ghost" id="ttsBtn" type="button" style="margin-left:8px">${esc(t('listen', '▶ Nghe'))}</button></h3>${story(id).split('\n\n').map(p => `<p class="prose" style="margin:.4em 0">${esc(p)}</p>`).join('') || `<p>${esc(v.summary)}</p>`}</div>
  ${tr ? `<p class="note">${esc(t('viNote', 'Phần thông tin chi tiết bên dưới là tiếng Việt.'))} <button class="btn sm ghost" id="trBtn" type="button">${esc(t('aiTr', 'Dịch phần còn lại bằng AI'))}</button></p>` : ''}
  <div class="box" style="box-shadow:none;background:var(--tint)"><dl class="kv" style="grid-template-columns:9em minmax(0,1fr)">
    <dt>Tên mới</dt><dd>${vi(v.newCommune)} (trước 7/2025: ${vi(v.oldDistrict)})</dd><dt>Hình thành</dt><dd>${vi(v.founded)}</dd><dt>Nên đến</dt><dd>${vi(v.bestTime || 'Chưa có thông tin riêng, hỏi cơ sở')}</dd>
    ${prof ? `<dt>Cơ sở</dt><dd>${esc(prof.name)}${prof.phone ? ' · ' + esc(prof.phone) : ''}${prof.address ? ' · ' + esc(prof.address) : ''}</dd>` : ''}</dl></div>
  <div><h3>Nên làm gì ở đây</h3><ul>${v.highlights.map(h => `<li>${vi(h)}</li>`).join('')}</ul></div>
  ${v.recognitions?.length ? `<div><h3>Ghi nhận</h3><ul>${v.recognitions.map(h => `<li>${vi(h)}</li>`).join('')}</ul></div>` : ''}
  <div><h3>${esc(t('dlg_ws', 'Buổi trải nghiệm nhận đặt lịch'))}</h3>${ws.length ? `<table class="xp"><tbody>${ws.map((w, i) => `<tr><td><b>${esc(wsName(id, w._i ?? i, w.name))}</b>${w.desc ? `<div class="small mute">${esc(w.desc)}</div>` : ''}<div class="small mute">${w.duration} ${esc(t('min', 'phút'))} · tối đa ${w.capacity} ${esc(t('guests', 'khách'))} · ${esc(w.slots)}</div></td><td style="white-space:nowrap"><b>${vnd(w.price)}</b><br><span class="badge ${w.est ? 'wait' : 'ok'}">${esc(w.est ? t('est', 'dự kiến') : t('upd', 'cơ sở đặt'))}</span></td><td><button class="btn sm" data-book="${id}|${esc(w.id)}" type="button">${esc(t('book', 'Đặt'))}</button></td></tr>`).join('')}</tbody></table>` : `<p class="mute">${esc(t('noBook', 'Chưa nhận đặt lịch trực tuyến'))}</p>`}
  ${v.experiences?.length ? `<p class="small mute">Theo nguồn tham khảo: ${v.experiences.map(e => esc(e.name)).join('; ')}. Giá và thời lượng hãy hỏi cơ sở.</p>` : ''}</div>
  ${productsOf(id).length ? `<p><a href="#san-pham" data-pfilter="${id}">Xem ${productsOf(id).length} sản phẩm của làng</a></p>` : ''}
  ${photos.length ? `<div><h3>Ảnh</h3><div class="gal">${photos.map(p => `<figure><img src="${esc(p.src)}" width="${p.w}" height="${p.h}" loading="lazy" alt="${esc(p.caption)}"><figcaption>${esc(p.caption)}<small>${esc(p.kind)} · ${esc(p.author)} · <a href="${esc(p.licenseUrl)}" target="_blank" rel="noopener">${esc(p.license)}</a> · <a href="${esc(p.page)}" target="_blank" rel="noopener">gốc</a></small></figcaption></figure>`).join('')}</div></div>` : ''}
  <p class="small">Xem thêm ảnh: <a href="${esc(searchLinks(v, 'pin'))}" target="_blank" rel="noopener">Pinterest</a> · <a href="${esc(searchLinks(v, 'g'))}" target="_blank" rel="noopener">Google Hình ảnh</a></p>
  <div id="social"><div class="skel" style="min-height:80px"></div></div>
  <details><summary>Nguồn tham khảo (${v.sources.length})</summary><ul class="small">${v.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a></li>`).join('')}</ul><p class="small mute">${esc(v.coordNote)}</p></details>`;
  const d = $('#dlg'); openDlg(d); d.scrollTop = 0; d.dataset.v = id;
  api('/view/' + id, { method: 'POST', body: {} }).catch(() => {});
  $('#ttsBtn').onclick = e => speak(story(id) || v.summary, e.currentTarget);
  d.addEventListener('close', () => window.speechSynthesis?.cancel(), { once: true });
  $('#intBtn').onclick = async e => { if (!(await need())) return; const b = e.currentTarget; busy(b, async () => { const r = await api('/interest/' + id, { method: 'POST', body: {} }); r.on ? S.interests.add(id) : S.interests.delete(id); b.textContent = r.on ? t('interested', '♥ Đã quan tâm') : t('interest', '♡ Quan tâm'); }); };
  const trBtn = $('#trBtn'); if (trBtn) trBtn.onclick = () => translateRest(trBtn);
  loadSocial(id);
  if (scroll) $('#social')?.scrollIntoView();
}

async function translateRest(btn) {
  const els = $$('.vi-t', $('#dB')), strings = els.map(e => e.textContent);
  btn.textContent = t('aiBusy', 'Đang dịch…'); btn.disabled = true;
  try { const r = await api('/translate', { method: 'POST', body: { lang: S.lang, strings } }); els.forEach((e, i) => { if (r.translations[i]) e.textContent = r.translations[i]; }); btn.remove(); }
  catch (e) { btn.disabled = false; btn.textContent = t('aiTr', 'Dịch bằng AI'); toast(e.code === 'ai_disabled' ? t('aiNo', 'Cần bật trợ lý AI để dịch phần này.') : e.message, true); }
}

async function loadSocial(id) {
  const box = $('#social'); let data;
  try { data = await api(`/village/${id}/social`); } catch (e) { box.innerHTML = `<p class="mute small">${esc(e.message)}</p>`; return; }
  const r = S.ratings[id];
  box.innerHTML = `<h3>Đánh giá${r ? ` <span class="stars">★ ${r.avg}</span> <span class="small mute">(${r.n})</span>` : ''}</h3>
  <div class="list">${data.reviews.map(x => `<div class="item"><div class="h"><b>${esc(x.name)}</b><span class="stars" aria-label="${x.stars} sao">${stars(x.stars)}</span></div><p style="margin:6px 0 0">${esc(x.text)}</p>${x.reply ? `<div class="rep"><b>Phản hồi của ban quản trị:</b> ${esc(x.reply)}</div>` : ''}</div>`).join('') || '<p class="mute">Chưa có đánh giá nào. Hãy là người đầu tiên.</p>'}</div>
  <form class="panel" id="rvF" style="margin-top:12px;box-shadow:none;border:1px solid var(--line)"><h3>Viết đánh giá</h3><div class="row2"><label class="fld"><span>Số sao</span><select name="stars">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${n} sao</option>`).join('')}</select></label></div><label class="fld"><span>Nhận xét</span><textarea name="text" maxlength="600" required minlength="2"></textarea></label><button class="btn sm" type="submit">Gửi đánh giá</button></form>
  <h3 style="margin-top:18px">Hỏi cơ sở</h3>
  <div class="list">${data.questions.map(x => `<div class="item"><div class="h"><b>${esc(x.name)}${x.mine ? ' (bạn)' : ''}</b><span class="small mute">${when(x.at)}</span></div><p style="margin:6px 0 0">${esc(x.text)}</p>${x.answer ? `<div class="rep"><b>Trả lời:</b> ${esc(x.answer)}</div>` : '<p class="small mute" style="margin:6px 0 0">Chờ cơ sở trả lời</p>'}</div>`).join('') || '<p class="mute">Chưa có câu hỏi nào được trả lời.</p>'}</div>
  <form class="mini" id="qsF"><input name="text" placeholder="Ví dụ: Xưởng có nhận nhóm trẻ em không?" maxlength="300" required minlength="3" aria-label="Câu hỏi cho cơ sở"><button class="btn sm" type="submit">Gửi</button></form>`;
  $('#rvF').onsubmit = async e => { e.preventDefault(); if (!(await need())) return; const f = e.target; busy(f.querySelector('button'), async () => { await api('/reviews', { method: 'POST', body: { village: id, stars: +f.stars.value, text: f.text.value } }); toast('Đã gửi đánh giá. Cảm ơn bạn!'); const b = await api('/bootstrap'); S.ratings = b.ratings; loadSocial(id); }); };
  $('#qsF').onsubmit = async e => { e.preventDefault(); if (!(await need())) return; const f = e.target; busy(f.querySelector('button'), async () => { await api('/questions', { method: 'POST', body: { village: id, text: f.text.value } }); toast('Đã gửi câu hỏi, cơ sở sẽ trả lời tại đây.'); loadSocial(id); }); };
}

/* ---------- Đặt lịch ---------- */
export async function openBooking(vid, wid = '', preset = {}) {
  const v = S.byId[vid]; if (!v) return;
  if (!(await need())) return;
  const ws = workshopsOf(vid);
  if (!ws.length) return toast(t('noBook', 'Làng này chưa nhận đặt lịch trực tuyến.'), true);
  const today = ymd(new Date());
  const f = $('#bkF');
  f.innerHTML = `<h2 id="bkT">${esc(t('bk_title', 'Đặt lịch trải nghiệm'))}: ${esc(v.name)}</h2>
  <label class="fld"><span>${esc(t('bk_ws', 'Buổi trải nghiệm'))}</span><select name="workshop" required>${ws.map((w, i) => `<option value="${esc(w.id)}">${esc(wsName(vid, w._i ?? i, w.name))} · ${vnd(w.price)}</option>`).join('')}</select></label>
  <div class="row2"><label class="fld"><span>${esc(t('bk_date', 'Ngày'))}</span><input type="date" name="date" min="${today}" required></label><label class="fld"><span>${esc(t('bk_slot', 'Giờ'))}</span><select name="slot" required></select></label></div>
  <div class="row2"><label class="fld"><span>${esc(t('bk_g', 'Số khách'))}</span><input type="number" name="guests" min="1" max="200" value="2" required inputmode="numeric"></label><label class="fld"><span>${esc(t('bk_phone', 'Số điện thoại'))}</span><input type="tel" name="phone" required inputmode="tel" autocomplete="tel" placeholder="09xx xxx xxx"></label></div>
  <label class="fld"><span>${esc(t('bk_name', 'Họ tên'))}</span><input name="name" required minlength="2" maxlength="60" autocomplete="name" value="${esc(S.user.name)}"></label>
  <label class="fld"><span>${esc(t('bk_note', 'Ghi chú'))}</span><textarea name="note" maxlength="300" placeholder="${esc(t('bk_noteph', 'Có trẻ nhỏ, cần hướng dẫn tiếng Anh…'))}"></textarea></label>
  <p class="panel" style="box-shadow:none;background:var(--tint);margin:0" aria-live="polite"><span id="bkLeft" class="small"></span><br><b>${esc(t('bk_total', 'Tạm tính'))}: <span id="bkSum"></span></b> <span class="small mute">(${esc(t('bk_quote', 'giá do cơ sở báo'))})</span></p>
  <p class="note">${esc(t('bk_disc', 'Đây là yêu cầu đặt lịch, chưa phải thanh toán. Cơ sở sẽ xác nhận hoặc từ chối; theo dõi trạng thái tại Hộ chiếu, mục Lịch đặt của tôi.'))}</p><p class="formerr" id="bkErr" role="alert"></p>
  <button class="btn" type="submit">${esc(t('bk_send', 'Gửi yêu cầu đặt lịch'))}</button>`;
  const W = () => ws.find(w => w.id === f.workshop.value);
  let booked = {};
  const slotsOf = w => String(w.slots || '08:30').split(',').map(s => s.trim()).filter(Boolean);
  const upd = async (refetch) => {
    const w = W(); if (!w) return;
    if (refetch !== 'slot') { const cur = f.slot.value; f.slot.innerHTML = slotsOf(w).map(s => `<option>${esc(s)}</option>`).join(''); if (slotsOf(w).includes(cur)) f.slot.value = cur; }
    if (f.date.value && refetch) { try { booked = (await api(`/availability?workshop=${encodeURIComponent(w.id)}&date=${f.date.value}`)).booked || {}; } catch { booked = {}; } }
    const left = f.date.value ? Math.max(0, w.capacity - (booked[f.slot.value] || 0)) : w.capacity;
    $('#bkLeft').textContent = f.date.value ? t('bk_left', 'Còn {l}/{c} chỗ', { l: left, c: w.capacity }) : `Tối đa ${w.capacity} khách mỗi khung giờ`;
    const g = +f.guests.value || 0; $('#bkSum').textContent = vnd(g * w.price);
    $('#bkErr').textContent = f.date.value && g > left ? t('bk_over', 'Số khách vượt quá số chỗ còn lại.') : '';
  };
  f.workshop.value = ws.find(w => w.id === wid)?.id || ws.find(w => w.id === preset.workshopId)?.id || ws[0].id;
  if (preset.date >= today) f.date.value = preset.date; if (preset.guests) f.guests.value = preset.guests;
  await upd(true);
  f.workshop.onchange = () => upd(true); f.date.onchange = () => upd(true); f.slot.onchange = () => upd('slot'); f.guests.oninput = () => upd(false);
  f.onsubmit = async e => {
    e.preventDefault(); const w = W(); $('#bkErr').textContent = '';
    await busy(f.querySelector('[type=submit]'), async () => {
      try {
        await api('/bookings', { method: 'POST', body: { village: vid, workshop: w.id, date: f.date.value, slot: f.slot.value, guests: +f.guests.value, name: f.name.value, phone: f.phone.value, note: f.note.value } });
        $('#bk').close(); toast(t('bk_sent', 'Đã gửi yêu cầu. Cơ sở sẽ xác nhận sớm.'));
        document.dispatchEvent(new CustomEvent('bookingchange'));
        $('#dlg').close(); location.hash = '#ho-chieu';
      } catch (err) { if (err.status === 409) { $('#bkErr').textContent = t('bk_full', 'Khung giờ này chỉ còn {l} chỗ.', { l: err.data?.left ?? 0 }); upd(true); } else throw err; }
    });
  };
  openDlg($('#bk'));
}
