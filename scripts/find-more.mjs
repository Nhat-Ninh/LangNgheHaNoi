// Tìm ảnh Wikimedia Commons theo từ khóa: node scripts/find-more.mjs "từ khóa 1" "từ khóa 2" ...
const UA = 'LangNgheHaNoiPhotoFinder/1.0 (educational project)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (const q of process.argv.slice(2)) {
  const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '12', gsrsearch: q + ' filetype:bitmap', prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '400' });
  let j; for (let i = 0; i < 4; i++) { const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.status === 429) { await sleep(4000 * (i + 1)); continue; } j = await r.json(); break; }
  console.log('\n## ' + q);
  for (const p of Object.values(j?.query?.pages || {}).sort((a, b) => a.index - b.index)) {
    const ii = p.imageinfo?.[0]; if (!ii || ii.width < 800) continue; const m = ii.extmetadata || {};
    console.log(`${ii.width}x${ii.height} | ${m.LicenseShortName?.value} | ${p.title} | ${(m.ImageDescription?.value || '').replace(/<[^>]+>/g, '').slice(0, 90)}`);
  }
  await sleep(1500);
}
