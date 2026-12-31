# Toplantı Özeti

Zoom kaydını veya dökümünü bu bilgisayarda özetler ve PDF üretir. Bulut yapay zeka servisi kullanmaz.

## Nasıl çalışır

1. Tarayıcı, ses veya video dosyasını WAV'a çevirir. (Zoom'un `.vtt` dökümü verilirse 1. ve 2. adım atlanır.)
2. whisper.cpp konuşmayı yazıya döker.
3. llama.cpp, dökümü bölüm bölüm özetler; kararları ve görevleri çıkarır.
4. Edge (yoksa Chrome) özeti PDF'e basar. PDF `ciktilar/` klasörüne kaydedilir.

## Çalıştırma

**Code → Download ZIP** ile indirip klasöre çıkarın. Klasörde terminal açın ve şunu yazın:

```powershell
.\baslat.bat
```

İlk çalıştırmada eksik olan her şeyi kendisi indirir (yaklaşık 5,7 GB), SHA-256 ile doğrular ve uygulamayı tarayıcıda açar. Sonraki açılışlarda aynı komut indirme yapmadan başlar. Yönetici izni gerekmez; her şey bu klasörün içinde kalır.

Gerekenler: 64 bit Windows 10/11, Edge veya Chrome, 7 GB boş disk, tercihen 16 GB RAM. İnternet yalnızca ilk kurulumda gerekir.

İndirilenler [kur.ps1](kur.ps1) dosyasında listelidir: Node.js (kurulu değilse), whisper.cpp, llama.cpp, konuşma modeli (Whisper large-v3-turbo) ve özet modeli (Qwen3-8B). Kendi modelinizi kullanmak için `modeller/` klasörüne bir `ggml-*.bin` veya `*.gguf` koyun; o model indirilmez.

## Gizlilik

- Sunucu yalnızca `127.0.0.1` adresini dinler; ağdaki başka bilgisayarlar erişemez.
- Uygulama kodu dışarıya istek atmaz. İnternete yalnızca kurulum betiği, eksik dosyaları indirmek için çıkar. Bu bilgisayar dışında bir model adresi verilirse uygulama açılmaz.
- Ses ve döküm iş bitince silinir. Uygulama yarıda kapanırsa kalanlar bir sonraki açılışta silinir.
- PDF'ler şifrelenmeden `ciktilar/` klasöründe kalır.
- PDF için açılan Edge, Microsoft'un programıdır; kendi arka plan trafiği bayraklarla kısıtlanır ama garanti edilemez. Kesin güvence için programları güvenlik duvarından engelleyin.

## Sınırlar

- Ses dosyasından gelen dökümde konuşmacı adı olmaz. Ad gerekiyorsa Zoom'un `.vtt` dökümünü kullanın.
- Model hata yapabilir. Denemelerde bir görev atlandı, iki ayrı iş karıştırıldı. Kararları ve görevleri paylaşmadan önce mutlaka kontrol edin.
- Dökümde aynen geçmeyen sorumlu adları silinir ve PDF içinde "Belirtilmedi" yazar.
- Yavaştır. i7-1255U işlemcide 88 saniyelik ses yaklaşık 2,5 dakikada döküldü, özet 3-5 dakika sürdü. Bir saatlik toplantı için tahmin: Zoom dökümüyle 30-40 dakika, sesten yaklaşık 2 saat.

## Test

`node --test test/test.js` (sahte modelle akışı dener, özet kalitesini ölçmez)

Gerçek modelle denemek için uygulama açıkken `node ornek/dene.js` çalıştırın. Önce `ornek/uydurma.wav` dosyasını bir kez üretin (Windows Türkçe sesi gerekir):

```powershell
powershell -ExecutionPolicy Bypass -File ornek\ses-uret.ps1 -Metin "$PWD\ornek\uydurma.txt" -Hedef "$PWD\ornek\uydurma.wav"
```
