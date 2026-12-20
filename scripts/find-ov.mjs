// Tìm ảnh trên Openverse, chỉ giấy phép cho dùng thương mại: node scripts/find-ov.mjs "từ khóa" ...
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (const q of process.argv.slice(2)) {
  const u = 'https://api.openverse.org/v1/images/?' + new URLSearchParams({ q, license: 'by,by-sa,cc0,pdm', page_size: '15', mature: 'false' });
  let j; for (let i = 0; i < 4; i++) { const r = await fetch(u, { headers: { 'User-Agent': 'LangNgheHaNoiPhotoFinder/1.0' } }); if (r.status === 429) { console.log('429, chờ'); await sleep(8000 * (i + 1)); continue; } j = await r.json(); break; }
  console.log('\n## ' + q + ' (' + (j?.result_count ?? '?') + ')');
  for (const x of j?.results || []) console.log(`${x.width}x${x.height} | ${x.license} ${x.license_version} | ${x.source} | ${x.creator} | ${(x.title || '').slice(0, 60)} | ${x.foreign_landing_url} | ${x.url}`);
  await sleep(2500);
}
