// node --test test/test.js
// Gerçek model yerine SAHTE bir yerel model kullanır: uygulamanın akışını dener, özet kalitesini değil.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { coz, parcala, konusmacilar } = require('../lib/transkript');
const { ozetle } = require('../lib/ozet');
const { html } = require('../lib/pdf');
const { yerelAdres } = require('../lib/modeller');

const KOK = path.join(__dirname, '..');
const ornek = fs.readFileSync(path.join(KOK, 'ornek', 'ornek-toplanti.vtt'), 'utf8');
const PORT = 8795;
const TABAN = `http://127.0.0.1:${PORT}`;
const CIKTI = process.env.TEST_CIKTI || fs.mkdtempSync(path.join(os.tmpdir(), 'ozet-test-'));

const PARCA = {
  ozet: 'Müşteri portalının yeni sürümü görüşüldü.',
  konular: [{ baslik: 'Ödeme sayfası', aciklama: 'Giriş ekranı bitti, ödeme sayfasında iki hata var.' }],
  kararlar: ['Yayın 15 Ocak tarihine alındı.'],
  gorevler: [
    { gorev: 'Ödeme sayfasındaki iki hatayı düzeltmek', sorumlu: 'Mehmet Şahin', tarih: 'Perşembe' },
    { gorev: 'Kullanıcı kılavuzunu güncellemek', sorumlu: 'Zeynep Çağlar', tarih: '' },
  ],
  acik_sorular: ['Eski sürüm ne zaman kapatılacak?'],
};
const GENEL = { baslik: 'Müşteri Portalı: Yeni Sürüm', ozet: 'Ekip yeni sürümün durumunu görüştü ve yayın tarihini belirledi. ĞÜŞİÖÇ ğüşıöç.' };

let sahte, surec;
before(async () => {
  sahte = http.createServer((i, y) => {
    let g = '';
    i.on('data', (d) => { g += d; });
    i.on('end', () => {
      const parca = JSON.parse(g).response_format.json_schema.schema.properties.konular;
      y.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(parca ? PARCA : GENEL) } }] }));
    });
  });
  await new Promise((c) => sahte.listen(0, '127.0.0.1', c));
  surec = spawn(process.execPath, ['sunucu.js'], {
    cwd: KOK, env: { ...process.env, PORT, CIKTI, LLAMA_URL: `http://127.0.0.1:${sahte.address().port}` },
  });
  await new Promise((c, r) => { surec.stdout.once('data', c); surec.once('exit', () => r(new Error('sunucu açılmadı'))); });
});
after(() => { surec.kill(); sahte.close(); });

test('vtt çözülür, konuşmacılar bulunur', () => {
  const s = coz(ornek, '.vtt');
  assert.equal(s.length, 6);
  assert.deepEqual(konusmacilar(s), ['Ayşe Demir', 'Mehmet Şahin', 'Zeynep Çağlar']);
  assert.equal(s[1].zaman, '00:00:10');
  assert.equal(coz('WEBVTT\r\n\r\n00:01.000 --> 00:02.000\r\nMerhaba\r\n', '.vtt')[0].metin, 'Merhaba');
});

test('uzun döküm kayıpsız bölünür', () => {
  const s = Array.from({ length: 500 }, (_, i) => ({ zaman: null, kisi: 'A', metin: `cümle ${i} ` + 'x'.repeat(80) }));
  s.push({ zaman: null, kisi: null, metin: 'y'.repeat(20000) });
  const p = parcala(s);
  assert.ok(p.every((x) => x.length <= 9000));
  for (let i = 0; i < 500; i++) assert.ok(p.some((x) => x.includes(`cümle ${i} `)));
  assert.equal(p.join('').match(/y/g).length, 20000);
});

test('bölümler birleşir, tekrarlar ayıklanır', async () => {
  const s = Array.from({ length: 300 }, () => ({ zaman: null, kisi: 'A', metin: 'z'.repeat(100) }));
  let cagri = 0;
  const o = await ozetle(s, async (_t, _k, sema) => { cagri++; return sema.properties.konular ? PARCA : GENEL; });
  assert.ok(cagri > 3);
  assert.equal(o.gorevler.length, 2);
  await assert.rejects(ozetle([], async () => ({})), /konuşma bulunamadı/);
});

test('dökümde geçmeyen sorumlu silinir', async () => {
  const s = [{ zaman: null, kisi: 'Ayşe Demir', metin: 'Zeynep çizsin. Sesli aramayı eklemiyoruz.' }];
  const adlar = ['Zeynep', 'Sesli arama eklenmesi', 'Ayşe Demir ve Zeynep', ''];
  const parca = { ...PARCA, gorevler: adlar.map((sorumlu, i) => ({ gorev: 'iş ' + i, sorumlu, tarih: '' })) };
  const o = await ozetle(s, async (_t, _k, sema) => (sema.properties.konular ? parca : GENEL));
  assert.deepEqual(o.gorevler.map((g) => g.sorumlu), ['Zeynep', '', 'Ayşe Demir ve Zeynep', '']);
});

test('PDF içeriğinde HTML etkisizdir', () => {
  const h = html({ ...PARCA, ...GENEL, katilimcilar: [], baslik: '<script>alert(1)</script>' }, 'bugün');
  assert.ok(!h.includes('<script>'));
});

test('model adresi dış sunucu olamaz', () => {
  assert.throws(() => yerelAdres('http://example.com'));
  assert.throws(() => yerelAdres('http://127.0.0.1.example.com'));
  assert.ok(yerelAdres('http://127.0.0.1:1'));
});

test('yabancı Host ve Origin reddedilir', async () => {
  const kod = (headers) => new Promise((c, r) => http.get(TABAN + '/api/durum', { headers }, (y) => { y.resume(); c(y.statusCode); }).on('error', r));
  assert.equal(await kod({ Host: 'kotu.example' }), 403);
  assert.equal(await kod({ Origin: 'http://kotu.example' }), 403);
  assert.equal(await kod({}), 200);
});

test('vtt yüklenir, PDF üretilir, geçici veri silinir', async () => {
  const { id } = await (await fetch(TABAN + '/api/is?ad=girdi.vtt', { method: 'POST', body: ornek })).json();
  let is;
  do {
    await new Promise((c) => setTimeout(c, 200));
    is = await (await fetch(`${TABAN}/api/is/${id}`)).json();
  } while (is.durum === 'suruyor');
  assert.equal(is.durum, 'bitti', is.hata);
  const pdf = Buffer.from(await (await fetch(`${TABAN}/api/is/${id}/pdf`)).arrayBuffer());
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(!fs.existsSync(path.join(KOK, 'gecici', String(PORT), id)));
  assert.equal((await fetch(TABAN + '/api/is?ad=zararli.exe', { method: 'POST', body: 'x' })).status, 400);
});
