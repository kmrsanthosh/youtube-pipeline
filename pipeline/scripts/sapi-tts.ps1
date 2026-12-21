# Windows built-in speech (System.Speech): writes a WAV file and prints word boundaries as JSON.
# Output is 16 kHz: SAPI reports AudioPosition as if the stream were 16 kHz, so other rates skew the timings.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File sapi-tts.ps1 -TextFile in.txt -OutFile out.wav [-Voice "name"] [-Rate 0]
param(
  [Parameter(Mandatory = $true)][string]$TextFile,
  [Parameter(Mandatory = $true)][string]$OutFile,
  [string]$Voice = "",
  [int]$Rate = 0
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech
$text = [System.IO.File]::ReadAllText($TextFile, [System.Text.Encoding]::UTF8)
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
if ($Voice -ne "") { $synth.SelectVoice($Voice) }
$synth.Rate = $Rate
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$synth.SetOutputToWaveFile($OutFile, $format)
$words = New-Object System.Collections.ArrayList
$synth.add_SpeakProgress({
  param($s, $e)
  [void]$words.Add(@{ pos = $e.CharacterPosition; len = $e.CharacterCount; ms = [math]::Round($e.AudioPosition.TotalMilliseconds) })
})
$synth.Speak($text)
$synth.SetOutputToNull()
$voiceName = $synth.Voice.Name
$synth.Dispose()
@{ voice = $voiceName; words = $words } | ConvertTo-Json -Depth 4 -Compress
