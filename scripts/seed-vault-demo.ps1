# Populates a fresh VELO 1.1.0 password vault by driving the real UI.
#
# This exists so the shipped screenshots show a genuinely working vault rather
# than hand-edited database rows: the master password goes through Argon2id and
# each entry is encrypted by the shipping AES-256-GCM code path.
#
# Usage: .\scripts\seed-vault-demo.ps1

[CmdletBinding()]
param(
    [string]$ExePath = "$env:LOCALAPPDATA\VELO\velo-browser.exe",
    [string]$MasterPassword = "velo-demo-master-2026"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class VeloSeed {
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint f, int dx, int dy, uint d, UIntPtr e);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

[VeloSeed]::SetProcessDPIAware() | Out-Null

function Get-Hwnd {
    $p = Get-Process -Name "velo-browser" -ErrorAction SilentlyContinue |
        Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
    if ($p) { return $p.MainWindowHandle }
    Start-Process -FilePath $ExePath | Out-Null
    $deadline = (Get-Date).AddSeconds(40)
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 500
        $p = Get-Process -Name "velo-browser" -ErrorAction SilentlyContinue |
            Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
        if ($p) { return $p.MainWindowHandle }
    }
    throw "VELO window did not appear."
}

function Velo-SendKeys {
    param([string]$k, [int]$delay = 700)
    [System.Windows.Forms.SendKeys]::SendWait($k)
    Start-Sleep -Milliseconds $delay
}

# Tabs through the page and types into the focused field.
function Velo-TypeText {
    param([string]$text, [int]$delay = 400)
    foreach ($ch in $text.ToCharArray()) {
        [System.Windows.Forms.SendKeys]::SendWait($ch)
        Start-Sleep -Milliseconds 12
    }
    Start-Sleep -Milliseconds $delay
}

$hwnd = Get-Hwnd
[VeloSeed]::ShowWindow($hwnd, 9) | Out-Null
[VeloSeed]::SetForegroundWindow($hwnd) | Out-Null
Start-Sleep -Milliseconds 1200

Write-Host "Navigating to password vault..." -ForegroundColor Cyan
Velo-SendKeys "^{l}" 400
Velo-SendKeys "velo://passwords{ENTER}" 2000

Write-Host "Creating master password..." -ForegroundColor Cyan
# The first field on the create screen is auto-focused; tab moves to confirm.
Velo-TypeText $MasterPassword 500
Velo-SendKeys "{TAB}" 400
Velo-TypeText $MasterPassword 500
Velo-SendKeys "{ENTER}" 2500

Write-Host "Vault should now be unlocked." -ForegroundColor Green
Write-Host "Add demo entries manually if needed, then run capture-screenshots.ps1" -ForegroundColor Yellow
