// Toplantı Özeti: yalnızca bu bilgisayardan erişilebilen yerel sunucu.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { randomUUID } = require('crypto');
const { spawn } = require('child_process');
const { pipeline } = require('stream/promises');
const { Transform } = require('stream');
const { coz } = require('./lib/transkript');
const { ozetle } = require('./lib/ozet');
const { pdfYaz } = require('./lib/pdf');
const modeller = require('./lib/modeller');

const PORT = Number(process.env.PORT || 8790);
const CIKTI = process.env.CIKTI || path.join(__dirname, 'ciktilar');
const GECICI = path.join(__dirname, 'gecici', String(PORT));
const SINIR = 2 * 1024 ** 3;
const TURLER = ['.vtt', '.txt', '.wav'];

const sil = (yol) => fs.rmSync(yol, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
const isler = new Map();
let kuyruk = Promise.resolve();

async function calistir(is, dosya, klasor) {
  try {
    let metin;
    let uzanti = is.uzanti;
    if (uzanti === '.wav') {
      is.asama = 'Konuşma yazıya dökülüyor';
      metin = await modeller.yaziyaDok(dosya, (y) => { is.asama = `Konuşma yazıya dökülüyor (%${y})`; });
      uzanti = '.vtt';
    } else metin = fs.readFileSync(dosya, 'utf8');

    is.asama = 'Yerel model hazırlanıyor';
    is.ozet = await ozetle(coz(metin, uzanti), modeller.sor, (i, n) => {
      is.asama = i < n ? `Özetleniyor (bölüm ${i + 1}/${n})` : 'Genel özet yazılıyor';
    });
    is.asama = 'PDF hazırlanıyor';
    const simdi = new Date();
    const gun = simdi.toLocaleDateString('sv-SE');
    const ad = is.ozet.baslik.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 60) || 'Toplantı';
    is.dosya = `${gun} ${ad} ${is.id.slice(0, 4)}.pdf`;
    fs.mkdirSync(CIKTI, { recursive: true });
    const tarih = `Özet tarihi: ${simdi.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    await pdfYaz(is.ozet, tarih, path.join(CIKTI, is.dosya), klasor);
    is.durum = 'bitti';
  } catch (e) {
    is.durum = 'hata';
    is.hata = e.message;
  } finally {
    try { sil(klasor); } catch (e) { console.error('Geçici dosya silinemedi:', klasor, e.message); }
  }
}

function json(y, kod, veri) {
  y.writeHead(kod, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  y.end(JSON.stringify(veri));
}

async function yukle(i, y, url) {
  const uzanti = path.extname(url.searchParams.get('ad') || '').toLowerCase();
  if (!TURLER.includes(uzanti)) return json(y, 400, { hata: 'Desteklenmeyen dosya türü.' });
  const is = { id: randomUUID(), uzanti, durum: 'suruyor', asama: 'Sırada bekliyor' };
  const klasor = path.join(GECICI, is.id);
  fs.mkdirSync(klasor, { recursive: true });
  const dosya = path.join(klasor, 'girdi' + uzanti);
  let boyut = 0;
  const sayac = new Transform({
    transform(d, _, c) { boyut += d.length; c(boyut > SINIR ? new Error('Dosya 2 GB sınırını aşıyor.') : null, d); },
  });
  try { await pipeline(i, sayac, fs.createWriteStream(dosya)); } catch (e) {
    sil(klasor);
    if (!y.destroyed) json(y, 400, { hata: e.message });
    return;
  }
  isler.set(is.id, is);
  kuyruk = kuyruk.then(() => calistir(is, dosya, klasor));
  json(y, 202, { id: is.id });
}

const sunucu = http.createServer(async (i, y) => {
  y.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
  y.setHeader('X-Content-Type-Options', 'nosniff');
  y.setHeader('Referrer-Policy', 'no-referrer');
  try {
    // Başka bir web sitesinin tarayıcı üzerinden bu sunucuya ulaşmasını engeller.
    const izinli = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
    const kaynak = i.headers.origin;
    if (!izinli.includes(i.headers.host) || (kaynak && !izinli.some((h) => kaynak === `http://${h}`))) return json(y, 403, { hata: 'Erişim yok.' });

    const url = new URL(i.url, `http://127.0.0.1:${PORT}`);
    const statik = {
      '/': ['index.html', 'text/html'], '/uygulama.js': ['uygulama.js', 'text/javascript'], '/stil.css': ['stil.css', 'text/css'],
    }[url.pathname];
    if (i.method === 'GET' && statik) {
      y.writeHead(200, { 'Content-Type': `${statik[1]}; charset=utf-8` });
      return y.end(fs.readFileSync(path.join(__dirname, 'public', statik[0])));
    }
    if (i.method === 'GET' && url.pathname === '/api/durum') return json(y, 200, modeller.durum());
    if (i.method === 'POST' && url.pathname === '/api/is') return await yukle(i, y, url);
    const m = url.pathname.match(/^\/api\/is\/([\w-]+)(\/pdf)?$/);
    const is = m && isler.get(m[1]);
    if (i.method === 'GET' && is && !m[2]) return json(y, 200, is);
    if (i.method === 'GET' && is && is.durum === 'bitti') {
      const pdf = fs.readFileSync(path.join(CIKTI, is.dosya));
      y.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(is.dosya)}` });
      return y.end(pdf);
    }
    json(y, 404, { hata: 'Bulunamadı.' });
  } catch (e) {
    if (!y.headersSent) json(y, 500, { hata: e.message }); else y.end();
  }
});

sunucu.requestTimeout = 0;
sunucu.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `${PORT} numaralı port dolu; uygulama zaten açık olabilir.` : e.message);
  process.exit(1);
});
sunucu.listen(PORT, '127.0.0.1', () => {
  sil(GECICI); // Yarıda kapanmış bir çalışmadan kalan toplantı verisi durmasın.
  const adres = `http://127.0.0.1:${PORT}`;
  console.log(`Toplantı Özeti hazır: ${adres}\nKullanırken bu pencereyi açık bırakın. Kapatmak için Ctrl+C.`);
  if (process.env.TARAYICI_AC) spawn('explorer.exe', [adres], { stdio: 'ignore' }).on('error', () => {});
});
process.on('exit', modeller.durdur);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(0));
