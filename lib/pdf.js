// Özeti HTML'e çevirip Windows'ta hazır bulunan Edge (yoksa Chrome) ile PDF'e basar.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { pathToFileURL } = require('url');

const TARAYICILAR = [
  `${process.env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env.ProgramFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
];

const k = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const madde = (d) => `<ul>${d.map((x) => `<li>${k(x)}</li>`).join('')}</ul>`;
const bolum = (baslik, dolu, icerik) => (dolu ? `<h2>${baslik}</h2>${icerik}` : '');

function html(o, tarih) {
  return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${k(o.baslik)}</title><style>
@page{size:A4;margin:20mm 18mm}
body{font:11pt/1.5 "Segoe UI",Arial,sans-serif;color:#1c2530;margin:0}
h1{font-size:21pt;line-height:1.2;margin:0 0 4pt}
h2{font-size:13pt;margin:18pt 0 6pt;break-after:avoid}
h3{font-size:11pt;margin:8pt 0 1pt;break-after:avoid}
p{margin:0 0 6pt}ul{margin:0;padding-left:16pt}li{margin-bottom:3pt;break-inside:avoid}
.bilgi{color:#5a6675;font-size:10pt;border-bottom:1px solid #c9d1da;padding-bottom:9pt;margin-bottom:12pt}
table{width:100%;border-collapse:collapse;font-size:10pt}
th,td{text-align:left;vertical-align:top;padding:5pt 7pt;border-bottom:1px solid #d9dfe6}
th{background:#eef2f6}tr{break-inside:avoid}
.not{margin-top:22pt;font-size:8.5pt;color:#5a6675}
</style></head><body>
<h1>${k(o.baslik)}</h1>
<p class="bilgi">${k(tarih)}${o.katilimcilar.length ? `<br>Konuşanlar: ${k(o.katilimcilar.join(', '))}` : ''}</p>
<p>${k(o.ozet)}</p>
${bolum('Kararlar', o.kararlar.length, madde(o.kararlar))}
${bolum('Yapılacaklar', o.gorevler.length, `<table><thead><tr><th>Görev</th><th>Sorumlu</th><th>Tarih</th></tr></thead><tbody>${
    o.gorevler.map((g) => `<tr><td>${k(g.gorev)}</td><td>${k(g.sorumlu) || 'Belirtilmedi'}</td><td>${k(g.tarih) || 'Belirtilmedi'}</td></tr>`).join('')}</tbody></table>`)}
${bolum('Konuşulan konular', o.konular.length, o.konular.map((x) => `<h3>${k(x.baslik)}</h3><p>${k(x.aciklama)}</p>`).join(''))}
${bolum('Açık kalan sorular', o.acik_sorular.length, madde(o.acik_sorular))}
<p class="not">Bu özet yerel bir yapay zeka modeliyle otomatik oluşturuldu. Paylaşmadan önce kararları ve görevleri kontrol edin.</p>
</body></html>`;
}

async function pdfYaz(ozet, tarih, hedef, gecici) {
  const tarayici = TARAYICILAR.find((t) => fs.existsSync(t));
  if (!tarayici) throw new Error('PDF için Microsoft Edge veya Google Chrome gerekli.');
  const sayfa = path.join(gecici, 'ozet.html');
  fs.writeFileSync(sayfa, html(ozet, tarih));
  await new Promise((coz, reddet) => {
    execFile(tarayici, [
      '--headless', '--disable-gpu', '--no-first-run', '--disable-sync', '--disable-extensions',
      '--disable-background-networking', '--disable-component-update', '--no-pdf-header-footer',
      `--user-data-dir=${path.join(gecici, 'profil')}`, `--print-to-pdf=${hedef}`, pathToFileURL(sayfa).href,
    ], { timeout: 60000, windowsHide: true }, (hata) => (hata ? reddet(hata) : coz()));
  });
  if (!fs.existsSync(hedef)) throw new Error('PDF oluşturulamadı.');
}

module.exports = { pdfYaz, html };
