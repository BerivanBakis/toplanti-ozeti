# Eksik araçları ve modelleri indirir, SHA-256 ile doğrular, yerlerine koyar.
# baslat.bat her açılışta çalıştırır; her şey yerindeyse hiçbir şey indirmez.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
$kok = $PSScriptRoot
$gecici = Join-Path $kok 'indirilen'
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'

# Var:   bulunursa indirme atlanır (elle konmuş başka bir model de olabilir)
# Hedef: zip ise açılacağı klasör, değilse dosyanın kendisi
$liste = @(
    @{ Ad = 'Node.js'; Var = 'araclar\node\node.exe'; Hedef = 'araclar\node\node.exe'; Boyut = 100523336
       Url = 'https://nodejs.org/dist/v26.15.1/win-x64/node.exe'
       Sha = 'b1ace379282a421fdd144e7b4b6870bec23daba268f8919e3405b307d7c5500e' }
    @{ Ad = 'Ses aracı (whisper.cpp)'; Var = 'araclar\whisper'; Hedef = 'araclar\whisper'; Boyut = 9168428
       Url = 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip'
       Sha = 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b' }
    @{ Ad = 'Özet aracı (llama.cpp)'; Var = 'araclar\llama'; Hedef = 'araclar\llama'; Boyut = 27825826
       Url = 'https://github.com/ggml-org/llama.cpp/releases/download/b13837/llama-b13837-bin-win-cpu-x64.zip'
       Sha = '34849d991854bd5c1fe021415e14e872ff58152adc56b51ac91d1e5d3fbe7883' }
    @{ Ad = 'Konuşma modeli'; Var = 'modeller\ggml-*.bin'; Hedef = 'modeller\ggml-large-v3-turbo-q5_0.bin'; Boyut = 574041195
       Url = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin'
       Sha = '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2' }
    @{ Ad = 'Özet modeli'; Var = 'modeller\*.gguf'; Hedef = 'modeller\Qwen3-8B-Q4_K_M.gguf'; Boyut = 5027783488
       Url = 'https://huggingface.co/Qwen/Qwen3-8B-GGUF/resolve/main/Qwen3-8B-Q4_K_M.gguf'
       Sha = 'd98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785' }
)

function Get-Uzunluk($yol) { if (Test-Path -LiteralPath $yol) { (Get-Item -LiteralPath $yol).Length } else { 0 } }

function Test-NodeUygun {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return $false }
    try { return [int]((& node -p 'process.versions.node.split(String.fromCharCode(46))[0]')) -ge 20 } catch { return $false }
}

function Install-Dosya($d) {
    $parca = Join-Path $gecici (Split-Path $d.Url -Leaf)
    $hedef = Join-Path $kok $d.Hedef
    # Bağlantı koparsa kaldığı yerden sürer.
    for ($i = 1; (Get-Uzunluk $parca) -lt $d.Boyut; $i++) {
        if ($i -gt 10) { throw "$($d.Ad) indirilemedi. İnternet bağlantısını kontrol edip aynı komutu yeniden çalıştırın; indirme kaldığı yerden sürer." }
        if ($i -gt 1) { Write-Host "  Bağlantı koptu, yeniden deneniyor ($i/10)"; Start-Sleep -Seconds 3 }
        & $curl -fL --proto '=https' --proto-redir '=https' --connect-timeout 30 --speed-limit 1000 --speed-time 60 --progress-bar -C - -o $parca $d.Url
    }
    Write-Host '  Doğrulanıyor'
    if ((Get-FileHash -LiteralPath $parca -Algorithm SHA256).Hash -ne $d.Sha) {
        Remove-Item -LiteralPath $parca -Force
        throw "$($d.Ad) dosyası bozuk indi ve silindi. Aynı komutu yeniden çalıştırın."
    }
    New-Item -ItemType Directory -Force (Split-Path $hedef) | Out-Null
    if ($parca.EndsWith('.zip')) {
        # Yarım açılmış klasör "kurulu" sayılmasın: önce ayrı yere aç, sonra taşı.
        $acik = Join-Path $gecici 'acik'
        if (Test-Path -LiteralPath $acik) { Remove-Item -LiteralPath $acik -Recurse -Force }
        Expand-Archive -LiteralPath $parca -DestinationPath $acik
        Move-Item -LiteralPath $acik -Destination $hedef
        Remove-Item -LiteralPath $parca -Force
    } else { Move-Item -LiteralPath $parca -Destination $hedef }
}

try {
    if (-not [Environment]::Is64BitOperatingSystem) { throw '64 bit Windows gerekir.' }
    Push-Location -LiteralPath $kok
    $eksik = @($liste | Where-Object { -not (Test-Path $_.Var) -and -not ($_.Ad -eq 'Node.js' -and (Test-NodeUygun)) })
    if ($eksik.Count) {
        New-Item -ItemType Directory -Force $gecici | Out-Null
        $kalan = 0
        foreach ($d in $eksik) { $kalan += $d.Boyut - (Get-Uzunluk (Join-Path $gecici (Split-Path $d.Url -Leaf))) }
        $bos = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($kok))).AvailableFreeSpace
        if ($bos -lt $kalan + 1GB) { throw ('Diskte yer yok: {0:N1} GB gerekli, {1:N1} GB boş.' -f (($kalan + 1GB) / 1GB), ($bos / 1GB)) }
        Write-Host ('İlk kurulum: {0:N1} GB indirilecek. Bu yalnızca bir kez yapılır.' -f ($kalan / 1GB))
        Write-Host 'Pencereyi kapatırsanız aynı komutla kaldığı yerden devam eder.'
        $n = 0
        foreach ($d in $eksik) {
            $n++
            Write-Host ''
            Write-Host ('[{0}/{1}] {2} ({3:N0} MB)' -f $n, $eksik.Count, $d.Ad, ($d.Boyut / 1MB))
            Install-Dosya $d
        }
        Remove-Item -LiteralPath $gecici -Recurse -Force
        Write-Host ''
        Write-Host 'Kurulum tamam.'
    }
    exit 0
} catch {
    Write-Host ''
    Write-Host "Kurulum tamamlanamadı: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
