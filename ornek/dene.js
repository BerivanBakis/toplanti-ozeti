// Uydurma toplantıyı çalışan uygulamaya gönderir, süreleri ve özeti yazar. node ornek/dene.js
const fs = require('fs'), path = require('path');
const T = 'http://127.0.0.1:8790';
const satir = fs.readFileSync(path.join(__dirname, 'uydurma.txt'), 'utf8').trim().split('\n');
const z = (i) => `00:${String(Math.floor(i * 6 / 60)).padStart(2, '0')}:${String(i * 6 % 60).padStart(2, '0')}.000`;
const vtt = 'WEBVTT\n\n' + satir.map((s, i) => `${z(i)} --> ${z(i + 1)}\n${s}`).join('\n\n');
(async () => {
  for (const [ad, govde] of [['girdi.wav', fs.readFileSync(path.join(__dirname, 'uydurma.wav'))], ['girdi.vtt', vtt]]) {
    const bas = Date.now(); let son = '', is;
    const { id } = await (await fetch(`${T}/api/is?ad=${ad}`, { method: 'POST', body: govde })).json();
    do {
      is = await (await fetch(`${T}/api/is/${id}`)).json();
      const a = is.asama.replace(/ \(%.*/, '');
      if (a !== son) { console.log(`${ad} ${((Date.now() - bas) / 1000).toFixed(0)}s ${a}`); son = a; }
      await new Promise((c) => setTimeout(c, 500));
    } while (is.durum === 'suruyor');
    console.log(`${ad} ${((Date.now() - bas) / 1000).toFixed(0)}s ${is.durum}`, JSON.stringify(is.hata || is.ozet, null, 1), is.dosya);
  }
})();
