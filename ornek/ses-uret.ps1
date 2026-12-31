# Uydurma toplantıyı Windows'un Türkçe sesiyle yerelde okutur.
param([string]$Metin, [string]$Hedef)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
[void][Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$s = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$s.Voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -eq 'tr-TR' } | Select-Object -First 1
$t = (Get-Content -LiteralPath $Metin -Encoding UTF8 | ForEach-Object { $_ -replace '^[^:]+:\s*', '' }) -join "`n"
$as = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$akis = $as.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null, @($s.SynthesizeTextToStreamAsync($t))).GetAwaiter().GetResult()
$g = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($akis)
$f = [System.IO.File]::Create($Hedef)
$g.CopyTo($f); $f.Close()
"$($s.Voice.DisplayName): $((Get-Item -LiteralPath $Hedef).Length) bayt"
