# VELO Browser — Process-Tree Memory & CPU Measurement Harness (Windows x64)
# Separates main VELO process from Microsoft Edge WebView2 child processes.
param(
    [string]$ExecutablePath = "src-tauri\target\release\velo-browser.exe",
    [int]$SampleSeconds = 10
)

if (-not (Test-Path $ExecutablePath)) {
    Write-Error "Executable not found at $ExecutablePath. Build release first via scripts\build-windows.ps1."
    exit 1
}

$sw = [System.Diagnostics.Stopwatch]::StartNew()
$proc = Start-Process -FilePath $ExecutablePath -PassThru
Start-Sleep -Seconds 3
$sw.Stop()

Write-Host "Startup wait sample: $($sw.ElapsedMilliseconds) ms (PID: $($proc.Id))" -ForegroundColor Cyan
Write-Host "Sampling for $SampleSeconds seconds..."
Start-Sleep -Seconds $SampleSeconds

$veloProc = Get-Process -Id $proc.Id -ErrorAction SilentlyContinue
$wv2Procs = Get-Process -Name "msedgewebview2" -ErrorAction SilentlyContinue

$veloRamMb = if ($veloProc) { [math]::Round($veloProc.WorkingSet64 / 1MB, 2) } else { 0 }
$wv2RamMb = if ($wv2Procs) { [math]::Round(($wv2Procs | Measure-Object WorkingSet64 -Sum).Sum / 1MB, 2) } else { 0 }

Write-Host "VELO Main Process RAM: $veloRamMb MB" -ForegroundColor Green
Write-Host "WebView2 Process Tree RAM: $wv2RamMb MB ($($wv2Procs.Count) processes)" -ForegroundColor Green
Write-Host "Combined Total RAM: $([math]::Round($veloRamMb + $wv2RamMb, 2)) MB" -ForegroundColor Yellow
