param(
    [int]$Port = 8080,
    [switch]$NoWindow
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

$url = "http://127.0.0.1:$Port"

# Gracefully stop any previous FlyMapServer listening on this port
try {
    $existing = Invoke-RestMethod -Uri "$url/api/health" -TimeoutSec 1 -ErrorAction Stop
    if ($existing.status -eq "ok") {
        Write-Host "[FlyMAP] Stopping previous engine on port $Port..."
        Invoke-RestMethod -Method Post -Uri "$url/api/shutdown" -TimeoutSec 1 -ErrorAction SilentlyContinue | Out-Null
        Start-Sleep -Milliseconds 400
    }
} catch {}

Write-Host "[FlyMAP] Compiling pure-Java backend..."
New-Item -ItemType Directory -Force -Path "build\classes" | Out-Null
$sources = Get-ChildItem -Path "src" -Filter "*.java" -Recurse | ForEach-Object { $_.FullName }
javac -d "build\classes" $sources
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[FlyMAP] Starting local engine on $url ..."
$javaProc = Start-Process -FilePath "java" -ArgumentList @("-cp", "build\classes", "com.flymap.bridge.FlyMapServer", "--port", "$Port", "--web", "web") -NoNewWindow -PassThru

try {
    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 150
        if ($javaProc.HasExited) {
            throw "FlyMapServer exited early (port $Port may be held by another application)."
        }
        try {
            $resp = Invoke-RestMethod -Uri "$url/api/health" -TimeoutSec 1
            if ($resp.status -eq "ok") { $ready = $true; break }
        } catch {}
    }
    if (-not $ready) {
        throw "FlyMapServer did not respond on $url/api/health"
    }

    if (-not $NoWindow) {
        $browserPaths = @(
            "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
            "${env:ProgramFiles}\Microsoft\Edge\Application\msedge.exe",
            "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe",
            "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
            "${env:LocalAppData}\Google\Chrome\Application\chrome.exe"
        )
        $browser = $browserPaths | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
        if ($browser) {
            Start-Process -FilePath $browser -ArgumentList @("--app=$url", "--start-maximized", "--window-position=0,0") -WindowStyle Maximized
        } else {
            Start-Process $url -WindowStyle Maximized
        }

        # Ensure the FlyMAP window maximizes even if the browser reused an existing profile size
        try {
            Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class FlyMapWin32 {
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
}
"@ -ErrorAction SilentlyContinue
            for ($w = 0; $w -lt 25; $w++) {
                Start-Sleep -Milliseconds 150
                $win = Get-Process -ErrorAction SilentlyContinue |
                    Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -like "FlyMAP*" } |
                    Select-Object -First 1
                if ($win) {
                    [FlyMapWin32]::ShowWindowAsync($win.MainWindowHandle, 3) | Out-Null
                    [FlyMapWin32]::SetForegroundWindow($win.MainWindowHandle) | Out-Null
                    break
                }
            }
        } catch {}
    }

    Write-Host "[FlyMAP] Running. Press Ctrl+C to shut down cleanly."
    while (-not $javaProc.HasExited) {
        Start-Sleep -Milliseconds 250
    }
} finally {
    if ($javaProc -and -not $javaProc.HasExited) {
        try {
            Invoke-RestMethod -Method Post -Uri "$url/api/shutdown" -TimeoutSec 1 | Out-Null
            Start-Sleep -Milliseconds 250
        } catch {}
        if (-not $javaProc.HasExited) {
            Stop-Process -Id $javaProc.Id -Force -ErrorAction SilentlyContinue
        }
    }
}
