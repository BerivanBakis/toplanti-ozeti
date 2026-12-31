// Zoom'un .vtt dökümünü (veya düz metni) konuşma satırlarına çevirir ve parçalara böler.

const ZAMAN = /^(?:(\d+):)?(\d{2}):(\d{2})[.,]\d{3}\s+-->/;

function vttCoz(metin) {
  const satirlar = [];
  for (const blok of metin.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const parca = blok.split('\n');
    const i = parca.findIndex((s) => ZAMAN.test(s));
    if (i === -1) continue;
    const [, saat = '0', dk, sn] = parca[i].match(ZAMAN);
    const icerik = parca.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (!icerik) continue;
    const k = icerik.match(/^([^:]{1,50}):\s+(.+)$/s);
    satirlar.push({
      zaman: `${saat.padStart(2, '0')}:${dk}:${sn}`,
      kisi: k ? k[1].trim() : null,
      metin: k ? k[2].trim() : icerik,
    });
  }
  // Aynı kişinin art arda gelen cümlelerini birleştir.
  const sonuc = [];
  for (const s of satirlar) {
    const son = sonuc[sonuc.length - 1];
    if (son && son.kisi === s.kisi && son.metin.length < 600) son.metin += ' ' + s.metin;
    else sonuc.push({ ...s });
  }
  return sonuc;
}

function coz(metin, uzanti) {
  if (uzanti === '.vtt') return vttCoz(metin);
  return metin
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => ({ zaman: null, kisi: null, metin: s }));
}

const satirYaz = (s) => `${s.zaman ? `[${s.zaman}] ` : ''}${s.kisi ? `${s.kisi}: ` : ''}${s.metin}`;

function parcala(satirlar, sinir = 9000) {
  const parcalar = [];
  let simdiki = '';
  for (const satir of satirlar) {
    let yazi = satirYaz(satir);
    while (yazi.length > sinir) {
      if (simdiki) { parcalar.push(simdiki); simdiki = ''; }
      parcalar.push(yazi.slice(0, sinir));
      yazi = yazi.slice(sinir);
    }
    if (simdiki && simdiki.length + yazi.length + 1 > sinir) { parcalar.push(simdiki); simdiki = ''; }
    simdiki += (simdiki ? '\n' : '') + yazi;
  }
  if (simdiki) parcalar.push(simdiki);
  return parcalar;
}

const konusmacilar = (satirlar) => [...new Set(satirlar.map((s) => s.kisi).filter(Boolean))];

module.exports = { coz, parcala, konusmacilar };
