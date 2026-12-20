// Tìm ảnh giấy phép mở (CC) qua Openverse cho các làng thiếu ảnh trên Commons.
const UA = 'LangNgheHaNoi-build/1.0 (student project; https://github.com/Nhat-Ninh/LangNgheHaNoi)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const Q = {
  chuyenmy: ['Chuyên Mỹ khảm trai', 'khảm trai Việt Nam', 'mother of pearl inlay Vietnam'],
  sondong: ['Sơn Đồng tượng gỗ', 'Son Dong statue village Hanoi', 'làng nghề Sơn Đồng'],
  phuvinh: ['Phú Vinh mây tre', 'Phu Vinh rattan Hanoi', 'rattan bamboo weaving Vietnam village'],
  hathai: ['Hạ Thái sơn mài', 'Ha Thai lacquer Hanoi', 'Vietnamese lacquer painting workshop'],
  changson: ['Chàng Sơn', 'Vietnamese paper fan village', 'quạt giấy Việt Nam'],
  thachxa: ['Thạch Xá chuồn chuồn tre', 'bamboo dragonfly Vietnam', 'chùa Tây Phương'],
  kieuky: ['Kiêu Kỵ dát vàng', 'Kieu Ky gold leaf', 'gold leaf beating Vietnam'],
  dasy: ['Đa Sỹ rèn', 'Da Sy blacksmith', 'Vietnamese blacksmith village forge'],
  chuong: ['làng Chuông nón lá', 'Chuong village conical hat', 'Vietnamese conical hat making'],
};
const out = {};
for (const [id, qs] of Object.entries(Q)) {
  const seen = new Map();
  for (const q of qs) {
    const u = new URL('https://api.openverse.org/v1/images/');
    u.searchParams.set('q', q); u.searchParams.set('page_size', '12'); u.searchParams.set('license_type', 'all-cc');
    const r = await fetch(u, { headers: { 'User-Agent': UA } });
    if (!r.ok) { console.error(id, q, r.status); await sleep(2000); continue; }
    const j = await r.json();
    for (const x of j.results || []) {
      if (seen.has(x.id)) continue;
      seen.set(x.id, { q, title: (x.title || '').slice(0, 70), w: x.width, h: x.height, lic: `${x.license}${x.license_version ? ' ' + x.license_version : ''}`, by: x.creator, src: x.source, url: x.url, thumb: x.thumbnail, page: x.foreign_landing_url, tags: (x.tags || []).slice(0, 5).map(t => t.name).join(',') });
    }
    await sleep(700);
  }
  out[id] = [...seen.values()];
  console.error(id, out[id].length);
}
console.log(JSON.stringify(out, null, 1));
