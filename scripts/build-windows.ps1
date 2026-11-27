# VELO Browser — Full Windows x64 Build, Verification & Release Packaging Script
$ErrorActionPreference = "Stop"

Write-Host "1/5 Installing frontend dependencies..." -ForegroundColor Cyan
npm install

Write-Host "2/5 Running TypeScript typecheck and Vite production build..." -ForegroundColor Cyan
npm run typecheck
npm run build

Write-Host "3/5 Running Rust unit tests..." -ForegroundColor Cyan
Push-Location src-tauri
cargo test
Pop-Location

Write-Host "4/5 Building Windows x64 release executable and NSIS installer..." -ForegroundColor Cyan
npm run tauri:build

Write-Host "5/5 Locating generated NSIS installer and generating SHA-256 checksum..." -ForegroundColor Cyan
$nsisDir = "src-tauri\target\release\bundle\nsis"
$installer = Get-ChildItem -Path $nsisDir -Filter "*-setup.exe" -ErrorAction Stop | Select-Object -First 1
if (-not $installer) {
    throw "NSIS installer (*-setup.exe) was not found in $nsisDir"
}

New-Item -ItemType Directory -Force -Path "release" | Out-Null
$destInstaller = "release\VELO_Setup.exe"
Copy-Item -Path $installer.FullName -Destination $destInstaller -Force

$hash = (Get-FileHash -Path $destInstaller -Algorithm SHA256).Hash
"$hash  VELO_Setup.exe" | Out-File -FilePath "release\SHA256SUMS.txt" -Encoding ascii

Write-Host "Release ready:" -ForegroundColor Green
Write-Host "  Installer: $destInstaller ($([math]::Round((Get-Item $destInstaller).Length / 1MB, 2)) MB)" -ForegroundColor Green
Write-Host "  SHA-256:   $hash" -ForegroundColor Green
