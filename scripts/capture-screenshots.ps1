# VELO Browser — screenshot capture
#
# Captures the running application window to PNG files under docs/screenshots/.
#
# IMPORTANT: WebView2 renders through a compositor that often returns a black
# frame when captured with PrintWindow(). We therefore use Windows' Graphics
# Capture API (CopyFromScreen) against the *visible* window rect, which captures
# the real rendered output. The window must be foreground and unobstructed.
#
# Usage:
#   .\scripts\capture-screenshots.ps1                 # capture all shots
#   .\scripts\capture-screenshots.ps1 -Shot newtab    # single shot
#
# Each shot runs a small "scenario": it drives the UI with keyboard input, then
# captures. This keeps the screenshots honest — they are the shipping app.

[CmdletBinding()]
param(
    [string]$ExePath = "$env:LOCALAPPDATA\VELO\velo-browser.exe",
    [string]$OutDir = (Join-Path $PSScriptRoot "..\docs\screenshots"),
    [string]$Shot = "all",
    [int]$WarmupMs = 3500
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;

public class VeloWin {
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint f, int dx, int dy, uint d, UIntPtr e);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

[VeloWin]::SetProcessDPIAware() | Out-Null
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

function Get-VeloWindow {
    $proc = Get-Process -Name "velo-browser" -ErrorAction SilentlyContinue |
        Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
    if (-not $proc) { return $null }
    return $proc.MainWindowHandle
}

function Connect-App {
    $hwnd = Get-VeloWindow
    if (-not $hwnd) {
        if (-not (Test-Path $ExePath)) {
            throw "VELO not found at $ExePath. Install the 1.1.0 build first."
        }
        Write-Host "Launching VELO..." -ForegroundColor Cyan
        Start-Process -FilePath $ExePath | Out-Null
        $deadline = (Get-Date).AddSeconds(40)
        while ((Get-Date) -lt $deadline) {
            Start-Sleep -Milliseconds 500
            $hwnd = Get-VeloWindow
            if ($hwnd) { break }
        }
        if (-not $hwnd) { throw "VELO window did not appear within 40s." }
        Start-Sleep -Milliseconds $WarmupMs
    }

    [VeloWin]::ShowWindow($hwnd, 9) | Out-Null   # SW_RESTORE
    [VeloWin]::SetForegroundWindow($hwnd) | Out-Null
    Start-Sleep -Milliseconds 700
    return $hwnd
}

function Capture-Window {
    param([IntPtr]$Hwnd, [string]$Name)

    # Bring the window up and let animations settle before grabbing pixels.
    [VeloWin]::SetForegroundWindow($Hwnd) | Out-Null
    Start-Sleep -Milliseconds 650

    $rect = New-Object VeloWin+RECT
    [VeloWin]::GetWindowRect($Hwnd, [ref]$rect) | Out-Null
    $w = $rect.Right - $rect.Left
    $h = $rect.Bottom - $rect.Top
    if ($w -le 0 -or $h -le 0) { throw "Invalid window rect for capture." }

    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    $gfx.CopyFromScreen($rect.Left, $rect.Top, 0, 0, (New-Object System.Drawing.Size $w, $h))
    $gfx.Dispose()

    $path = Join-Path $OutDir "$Name.png"
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()

    Write-Host ("  saved {0}  ({1}x{2})" -f $path, $w, $h) -ForegroundColor Green
    return $path
}

function Send-Keys {
    param([string]$Keys, [int]$DelayMs = 900)
    [System.Windows.Forms.SendKeys]::SendWait($Keys)
    Start-Sleep -Milliseconds $DelayMs
}

function Focus-AddressBar {
    # Ctrl+L focuses and selects the omnibox in VELO.
    Send-Keys "^{l}" 500
}

$hwnd = Connect-App
Write-Host "VELO window: $hwnd"

# Each scenario navigates to a known state before capturing.
$scenarios = [ordered]@{
    "01-newtab-light" = {
        $null = Focus-AddressBar
        Send-Keys "{ESC}" 400
        Send-Keys "^{l}" 300
        Send-Keys "velo://newtab{ENTER}" 1400
    }
    "02-omnibox-suggestions" = {
        Focus-AddressBar
        Send-Keys "git" 1200
    }
    "03-browser-menu" = {
        $null = Focus-AddressBar
        Send-Keys "{ESC}" 300
        Send-Keys "velo://newtab{ENTER}" 1200
        # Open the ⋮ menu by mouse: it is the last toolbar button on the right.
        $rect = New-Object VeloWin+RECT
        [VeloWin]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
        $x = $rect.Right - 32
        $y = $rect.Top + 62
        [VeloWin]::SetCursorPos($x, $y) | Out-Null
        Start-Sleep -Milliseconds 250
        [VeloWin]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
        [VeloWin]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
        Start-Sleep -Milliseconds 900
    }
    "04-passwords" = {
        Focus-AddressBar
        Send-Keys "velo://passwords{ENTER}" 1800
    }
    "05-downloads" = {
        Focus-AddressBar
        Send-Keys "velo://downloads{ENTER}" 1600
    }
    "06-settings" = {
        Focus-AddressBar
        Send-Keys "velo://settings{ENTER}" 1600
    }
    "08-dark-newtab" = {
        $null = Focus-AddressBar
        Send-Keys "{ESC}" 300
        Send-Keys "velo://newtab{ENTER}" 1500
    }
    "07-bookmarks" = {
        Focus-AddressBar
        Send-Keys "velo://bookmarks{ENTER}" 1600
    }
}

$targets = if ($Shot -eq "all") { $scenarios.Keys } else { @($Shot) }

foreach ($name in $targets) {
    if (-not $scenarios.Contains($name)) {
        Write-Warning "Unknown shot '$name'"
        continue
    }
    Write-Host "Scenario: $name" -ForegroundColor Cyan
    & $scenarios[$name]
    Capture-Window -Hwnd $hwnd -Name $name | Out-Null
}

Write-Host "`nDone. Files in $OutDir" -ForegroundColor Green
Get-ChildItem $OutDir -Filter "*.png" | Select-Object Name, @{n = "KB"; e = { [math]::Round($_.Length / 1KB, 1) } }
