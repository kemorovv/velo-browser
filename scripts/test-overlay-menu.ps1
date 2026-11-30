# Deterministic live check of the overlay menu.
#
# 1. launches the installed build
# 2. clicks the address bar (mouse, not a shortcut) and navigates to a URL
# 3. verifies the navigation really happened (history entry)
# 4. captures the page, opens the browser menu, captures again, closes it
#
# The captures are written to %TEMP%\velo-menu-test for pixel comparison.

[CmdletBinding()]
param(
    [string]$Url = "http://127.0.0.1:8765/",
    [string]$OutDir = "$env:TEMP\velo-menu-test"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class MenuTest {
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint f, int dx, int dy, uint d, UIntPtr e);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

[MenuTest]::SetProcessDPIAware() | Out-Null
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$exe = "$env:LOCALAPPDATA\VELO\velo-browser.exe"
Get-Process velo-browser -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 1000
Start-Process -FilePath $exe | Out-Null

$deadline = (Get-Date).AddSeconds(40)
$hwnd = [IntPtr]::Zero
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 400
    $proc = Get-Process velo-browser -ErrorAction SilentlyContinue |
        Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
    if ($proc) { $hwnd = $proc.MainWindowHandle; break }
}
if ($hwnd -eq [IntPtr]::Zero) { throw "VELO window did not appear" }

[MenuTest]::ShowWindow($hwnd, 9) | Out-Null
[MenuTest]::SetForegroundWindow($hwnd) | Out-Null
Start-Sleep -Seconds 5   # let WebView2 finish initialising

$rect = New-Object MenuTest+RECT
[MenuTest]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
$width = $rect.Right - $rect.Left
$height = $rect.Bottom - $rect.Top

function Click([int]$x, [int]$y) {
    [MenuTest]::SetCursorPos($x, $y) | Out-Null
    Start-Sleep -Milliseconds 200
    [MenuTest]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
    [MenuTest]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 250
}

# Click into the address bar rather than relying on a keyboard shortcut, which
# is easy to lose while WebView2 is still starting up.
Click ($rect.Left + [int]($width / 2)) ($rect.Top + 62)
[System.Windows.Forms.SendKeys]::SendWait("^a")
Start-Sleep -Milliseconds 200

foreach ($ch in $Url.ToCharArray()) {
    $s = [string]$ch
    if ("+^%~()[]{}".Contains($s)) { [System.Windows.Forms.SendKeys]::SendWait("{$s}") }
    else { [System.Windows.Forms.SendKeys]::SendWait($s) }
    Start-Sleep -Milliseconds 20
}
[System.Windows.Forms.SendKeys]::SendWait("{ENTER}")
Start-Sleep -Seconds 5

# Confirm the navigation actually happened before trusting the screenshots.
$db = "$env:APPDATA\com.velo.browser\velo.db"
$probe = @"
import sqlite3, sys
db = r'$db'
con = sqlite3.connect(f'file:{db}?mode=ro', uri=True)
row = con.execute("SELECT url FROM history ORDER BY id DESC LIMIT 1").fetchone()
print(row[0] if row else '')
"@
$path = Join-Path $env:TEMP "velo-last-hist.py"
$probe | Set-Content -Path $path -Encoding utf8
$lastUrl = (python $path).Trim()
Write-Host "last visited: $lastUrl"
if ($lastUrl -notlike "*127.0.0.1:8765*") {
    Write-Warning "Navigation to the test page did not register in history; screenshots may show the start page."
}

function Capture([string]$name) {
    # Do NOT re-focus the main window here: the menu lives in its own top-level
    # window, and raising the browser would hide it behind the page — the exact
    # behaviour this test is meant to observe.
    Start-Sleep -Milliseconds 300
    $bmp = New-Object System.Drawing.Bitmap $width, $height
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    $gfx.CopyFromScreen($rect.Left, $rect.Top, 0, 0, (New-Object System.Drawing.Size $width, $height))
    $gfx.Dispose()
    $out = Join-Path $OutDir "$name.png"
    $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "  captured $out"
}

Capture "01-before"

# Browser menu button: last toolbar control before the window buttons.
Click ($rect.Right - 32) ($rect.Top + 62)
Start-Sleep -Milliseconds 900
Capture "02-menu-open"

[System.Windows.Forms.SendKeys]::SendWait("{ESC}")
Start-Sleep -Milliseconds 700
Capture "03-after-close"

Write-Host "done"
