# VELO Browser — Windows 10/11 x64 Environment Check
Write-Host "=== VELO Browser Environment Inspection ===" -ForegroundColor Cyan

$checks = @(
    @{ Name = "Rust (rustc)"; Cmd = "rustc --version" },
    @{ Name = "Cargo"; Cmd = "cargo --version" },
    @{ Name = "Node.js"; Cmd = "node --version" },
    @{ Name = "npm"; Cmd = "npm --version" },
    @{ Name = "Git"; Cmd = "git --version" }
)

foreach ($c in $checks) {
    try {
        $out = Invoke-Expression $c.Cmd 2>&1
        Write-Host "[OK] $($c.Name): $out" -ForegroundColor Green
    } catch {
        Write-Host "[MISSING] $($c.Name)" -ForegroundColor Red
    }
}

$wv2Key = "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
if (Test-Path $wv2Key) {
    $pv = (Get-ItemProperty -Path $wv2Key).pv
    Write-Host "[OK] Microsoft Edge WebView2 Runtime: $pv" -ForegroundColor Green
} else {
    Write-Host "[MISSING] Microsoft Edge WebView2 Runtime (install Evergreen Bootstrapper)" -ForegroundColor Yellow
}
