const $ = (id) => document.getElementById(id);
const METIN = ['vtt', 'txt'];
const SES = ['m4a', 'mp4', 'mp3', 'wav'];
let mesgul = false;

async function al(adres, secenek) {
  const y = await fetch(adres, secenek);
  const v = await y.json();
  if (!y.ok) throw new Error(v.hata || 'Bilinmeyen hata');
  return v;
}

// Ses, tarayıcının kendi çözücüsüyle 16 kHz tek kanallı WAV'a çevrilir (ffmpeg gerekmez).
async function wavYap(dosya) {
  const ctx = new OfflineAudioContext(1, 1, 16000);
  let ses;
  try { ses = await ctx.decodeAudioData(await dosya.arrayBuffer()); } catch {
    throw new Error('Dosyadaki ses okunamadı. Zoom klasöründeki yalnızca ses dosyasını (m4a) deneyin.');
  }
  const kanallar = Array.from({ length: ses.numberOfChannels }, (_, i) => ses.getChannelData(i));
  const pcm = new Int16Array(ses.length);
  for (let i = 0; i < pcm.length; i++) {
    let t = 0;
    for (const k of kanallar) t += k[i];
    pcm[i] = Math.max(-1, Math.min(1, t / kanallar.length)) * 32767;
  }
  const b = new DataView(new ArrayBuffer(44));
  const yaz = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  yaz(0, 'RIFF'); b.setUint32(4, 36 + pcm.byteLength, true); yaz(8, 'WAVEfmt ');
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, 16000, true); b.setUint32(28, 32000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
  yaz(36, 'data'); b.setUint32(40, pcm.byteLength, true);
  return new Blob([b, pcm]);
}

function listeEkle(baslik, maddeler) {
  if (!maddeler.length) return;
  const h = document.createElement('h3');
  h.textContent = baslik;
  const ul = document.createElement('ul');
  for (const m of maddeler) {
    const li = document.createElement('li');
    li.textContent = m;
    ul.append(li);
  }
  $('ayrinti').append(h, ul);
}

function goster(is) {
  $('baslik').textContent = is.ozet.baslik;
  $('ozet').textContent = is.ozet.ozet;
  $('ayrinti').replaceChildren();
  listeEkle('Kararlar', is.ozet.kararlar);
  listeEkle('Yapılacaklar', is.ozet.gorevler.map((g) => [g.gorev, g.sorumlu, g.tarih].filter(Boolean).join(', ')));
  listeEkle('Açık kalan sorular', is.ozet.acik_sorular);
  $('indir').href = `/api/is/${is.id}/pdf`;
  $('sonuc').hidden = false;
}

async function isle(dosya) {
  if (!dosya || mesgul) return;
  mesgul = true;
  $('dosya').disabled = true;
  $('alan').classList.add('mesgul');
  $('sonuc').hidden = true;
  try {
    const uzanti = dosya.name.split('.').pop().toLowerCase();
    let govde = dosya;
    let ad = 'girdi.' + uzanti;
    if (SES.includes(uzanti)) {
      $('asama').textContent = 'Ses hazırlanıyor';
      govde = await wavYap(dosya);
      ad = 'girdi.wav';
    } else if (!METIN.includes(uzanti)) throw new Error('Bu dosya türü desteklenmiyor.');
    const { id } = await al('/api/is?ad=' + ad, { method: 'POST', body: govde });
    for (;;) {
      const is = await al('/api/is/' + id);
      if (is.durum === 'hata') throw new Error(is.hata);
      if (is.durum === 'bitti') {
        goster(is);
        $('asama').textContent = `PDF hazır, ciktilar klasörüne kaydedildi: ${is.dosya}`;
        break;
      }
      $('asama').textContent = is.asama + '…';
      await new Promise((c) => setTimeout(c, 1000));
    }
  } catch (e) {
    $('asama').textContent = 'Olmadı: ' + e.message;
  } finally {
    mesgul = false;
    $('dosya').disabled = false;
    $('dosya').value = '';
    $('alan').classList.remove('mesgul');
  }
}

$('dosya').addEventListener('change', (e) => isle(e.target.files[0]));
for (const olay of ['dragover', 'dragleave', 'drop']) {
  $('alan').addEventListener(olay, (e) => {
    e.preventDefault();
    $('alan').classList.toggle('ustunde', olay === 'dragover');
    if (olay === 'drop') isle(e.dataTransfer.files[0]);
  });
}

al('/api/durum').then((d) => {
  if (!d.eksik.length) return;
  $('eksik').textContent = 'Kurulum tamamlanmadı. Eksik olanlar:\n' + d.eksik.join('\n');
  $('eksik').hidden = false;
});
