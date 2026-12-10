param(
    [int]$Port = 8000
)

$ErrorActionPreference = 'Stop'

$ngrokCmd = Get-Command ngrok -ErrorAction SilentlyContinue
if ($ngrokCmd) {
    $ngrokExe = $ngrokCmd.Source
} else {
    $fallback = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages\Ngrok.Ngrok_Microsoft.Winget.Source_8wekyb3d8bbwe\ngrok.exe'
    if (Test-Path $fallback) {
        $ngrokExe = $fallback
    } else {
        Write-Error "ngrok executable not found. Install ngrok or add it to PATH."
        exit 1
    }
}

Write-Host "Starting ngrok tunnel on http://127.0.0.1:$Port ..." -ForegroundColor Cyan
Write-Host "Tip: Use Port 8000 when serving Django + built frontend (dist), or -Port 5173 for Vite dev server." -ForegroundColor DarkGray

& $ngrokExe http "127.0.0.1:$Port"
