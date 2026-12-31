// Yerel yapay zeka araçlarını (whisper.cpp ve llama.cpp) çalıştırır. İnternete istek atmaz.
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');

const KOK = path.join(__dirname, '..');
const ARACLAR = path.join(KOK, 'araclar');
const MODELLER = path.join(KOK, 'modeller');
const LLAMA_PORT = 8791;

// Araçlar yoldaki Türkçe harfleri okuyamıyor: uygulama klasöründe çalıştırılıp göreli yol verilir.
const goreli = (yol) => path.relative(KOK, yol);

function dosyaBul(klasor, uygun) {
  if (!fs.existsSync(klasor)) return null;
  for (const e of fs.readdirSync(klasor, { recursive: true })) {
    if (uygun(path.basename(e).toLowerCase())) return path.join(klasor, e);
  }
  return null;
}

const bul = () => ({
  whisper: dosyaBul(ARACLAR, (a) => a === 'whisper-cli.exe'),
  whisperModel: dosyaBul(MODELLER, (a) => a.startsWith('ggml-') && a.endsWith('.bin')),
  llama: dosyaBul(ARACLAR, (a) => a === 'llama-server.exe'),
  llamaModel: dosyaBul(MODELLER, (a) => a.endsWith('.gguf')),
});

// Dışarıdan verilen adres ancak bu bilgisayarın kendisi olabilir.
function yerelAdres(adres) {
  const u = new URL(adres);
  if (u.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) {
    throw new Error('Güvenlik: model adresi yalnızca bu bilgisayar (127.0.0.1) olabilir.');
  }
  return u;
}
const disAdres = process.env.LLAMA_URL ? yerelAdres(process.env.LLAMA_URL) : null;

function durum() {
  const b = bul();
  return {
    ses: Boolean(b.whisper && b.whisperModel),
    ozet: Boolean(disAdres || (b.llama && b.llamaModel)),
    eksik: [
      !b.whisper && 'araclar/ içinde whisper-cli.exe',
      !b.whisperModel && 'modeller/ içinde ggml-*.bin (konuşma modeli)',
      !disAdres && !b.llama && 'araclar/ içinde llama-server.exe',
      !disAdres && !b.llamaModel && 'modeller/ içinde *.gguf (özet modeli)',
    ].filter(Boolean),
  };
}

// fetch 5 dakikada zaman aşımına uğruyor; işlemcide çalışan model daha uzun sürebilir.
function istek(adres, govde) {
  return new Promise((coz, reddet) => {
    const veri = govde ? Buffer.from(JSON.stringify(govde)) : null;
    const r = http.request(adres, {
      method: veri ? 'POST' : 'GET',
      headers: veri ? { 'Content-Type': 'application/json', 'Content-Length': veri.length } : {},
    }, (y) => {
      const p = [];
      y.on('data', (d) => p.push(d));
      y.on('error', reddet);
      y.on('end', () => {
        const metin = Buffer.concat(p).toString('utf8');
        if (y.statusCode !== 200) return reddet(new Error(`Yerel model hatası (${y.statusCode}): ${metin.slice(0, 300)}`));
        try { coz(JSON.parse(metin)); } catch (e) { reddet(e); }
      });
    });
    r.on('error', reddet);
    r.end(veri);
  });
}

let surec = null;
let hazir = null;

function llamaBaslat() {
  if (disAdres) return Promise.resolve(disAdres);
  if (hazir) return hazir;
  const { llama, llamaModel } = bul();
  if (!llama || !llamaModel) return Promise.reject(new Error('Özet modeli kurulu değil. baslat.bat dosyasını yeniden çalıştırın.'));
  const adres = new URL(`http://127.0.0.1:${LLAMA_PORT}`);
  hazir = (async () => {
    surec = spawn(llama, ['-m', goreli(llamaModel), '--host', '127.0.0.1', '--port', String(LLAMA_PORT), '-c', '16384', '-np', '1'],
      { cwd: KOK, stdio: 'ignore', windowsHide: true });
    let bitti = false;
    surec.on('error', () => { bitti = true; });
    surec.on('exit', () => { bitti = true; hazir = null; surec = null; });
    for (let i = 0; i < 180; i++) {
      if (bitti) throw new Error('Özet modeli başlatılamadı.');
      try { await istek(new URL('/health', adres)); return adres; } catch { /* model hâlâ yükleniyor */ }
      await new Promise((c) => setTimeout(c, 1000));
    }
    throw new Error('Özet modeli 3 dakikada yüklenemedi.');
  })();
  hazir.catch(() => { durdur(); hazir = null; });
  return hazir;
}

async function sor(sistem, kullanici, sema) {
  const adres = await llamaBaslat();
  const y = await istek(new URL('/v1/chat/completions', adres), {
    messages: [{ role: 'system', content: sistem }, { role: 'user', content: kullanici }],
    temperature: 0.2,
    max_tokens: 3000,
    chat_template_kwargs: { enable_thinking: false },
    response_format: { type: 'json_schema', json_schema: { name: 'cikti', strict: true, schema: sema } },
  });
  const secim = y.choices[0];
  if (secim.finish_reason === 'length') throw new Error('Model yanıtı yarıda kesildi; özet güvenilir olmayacağı için iş durduruldu.');
  return JSON.parse(secim.message.content);
}

function yaziyaDok(wav, ilerleme) {
  const { whisper, whisperModel } = bul();
  if (!whisper || !whisperModel) return Promise.reject(new Error('Konuşma modeli kurulu değil. baslat.bat dosyasını yeniden çalıştırın.'));
  const cikti = wav.replace(/\.wav$/, '');
  return new Promise((coz, reddet) => {
    const p = spawn(whisper, ['-m', goreli(whisperModel), '-f', goreli(wav), '-l', 'tr', '-t', String(Math.max(4, os.cpus().length - 2)), '-ovtt', '-of', goreli(cikti), '-pp'], { cwd: KOK, windowsHide: true });
    let hata = '';
    p.stdout.resume();
    p.stderr.on('data', (d) => {
      hata = (hata + d).slice(-2000);
      const m = [...String(d).matchAll(/progress\s*=\s*(\d+)%/g)].pop();
      if (m) ilerleme(Number(m[1]));
    });
    p.on('error', reddet);
    p.on('close', (kod) => {
      if (kod !== 0 || !fs.existsSync(cikti + '.vtt')) return reddet(new Error('Ses yazıya dökülemedi: ' + hata.slice(-300)));
      coz(fs.readFileSync(cikti + '.vtt', 'utf8'));
    });
  });
}

function durdur() { if (surec) surec.kill(); }

module.exports = { durum, sor, yaziyaDok, durdur, yerelAdres };
