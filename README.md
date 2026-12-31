# Toplantı Özeti

Zoom kaydını veya dökümünü bu bilgisayarda özetler ve PDF üretir. Bulut yapay zeka servisi kullanmaz.

## Nasıl çalışır

1. Tarayıcı, ses veya video dosyasını WAV'a çevirir. (Zoom'un `.vtt` dökümü verilirse 1. ve 2. adım atlanır.)
2. whisper.cpp konuşmayı yazıya döker.
3. llama.cpp, dökümü bölüm bölüm özetler; kararları ve görevleri çıkarır.
4. Edge (yoksa Chrome) özeti PDF'e basar. PDF `ciktilar/` klasörüne kaydedilir.

## Kurulum

Node.js gerekir; npm paketi yoktur. Aşağıdakiler bir kez indirilir:

| Ne | Nereye |
|---|---|
| whisper.cpp `whisper-bin-x64.zip` (GitHub: ggml-org/whisper.cpp) | `araclar/whisper/` içine açın |
| llama.cpp `bin-win-cpu-x64.zip` (GitHub: ggml-org/llama.cpp) | `araclar/llama/` içine açın |
| Konuşma modeli `ggml-large-v3-turbo-q5_0.bin`, 574 MB (Hugging Face: ggerganov/whisper.cpp) | `modeller/` |
| Özet modeli `Qwen3-8B-Q4_K_M.gguf`, 5 GB (Hugging Face: Qwen/Qwen3-8B-GGUF) | `modeller/` |

Her model türünden klasörde tek dosya bulundurun. Sonra `baslat.bat` dosyasını açın.

## Gizlilik

- Sunucu yalnızca `127.0.0.1` adresini dinler; ağdaki başka bilgisayarlar erişemez.
- Uygulama kodu dışarıya istek atmaz. Bu bilgisayar dışında bir model adresi verilirse uygulama açılmaz.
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
