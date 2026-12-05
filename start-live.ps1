# Supiri.Lk one-click LIVE starter (double-click start-live.bat).
# 1) Stops any old API/tunnel  2) Starts the API on port 5000
# 3) Starts a Cloudflare quick tunnel  4) Points the frontend defaults at the tunnel URL
# 5) Commits + pushes the deployment branch (GitHub Pages redeploys automatically)
$ErrorActionPreference = 'Continue'
$root = $PSScriptRoot
Set-Location $root
Write-Host '=== Supiri.Lk LIVE starter ===' -ForegroundColor Cyan

Write-Host '[1/5] Stopping old API / tunnel processes...'
Get-NetTCPConnection -LocalPort 5000 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

Write-Host '[2/5] Starting API server on port 5000...'
$api = Start-Process node -ArgumentList 'server.js' -WorkingDirectory "$root\server" -WindowStyle Hidden -PassThru
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 1
  try {
    $r = Invoke-WebRequest -Uri 'http://localhost:5000/api/products' -UseBasicParsing -TimeoutSec 3
    if ($r.StatusCode -ge 200) { $ready = $true; break }
  } catch { }
}
if (-not $ready) { Write-Host 'ERROR: API server did not start on port 5000.' -ForegroundColor Red; exit 1 }
Write-Host ("API running (PID {0})" -f $api.Id) -ForegroundColor Green

Write-Host '[3/5] Starting Cloudflare tunnel...'
$cf = 'C:\Program Files (x86)\cloudflared\cloudflared.exe'
if (-not (Test-Path $cf)) {
  $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
  if ($cmd) { $cf = $cmd.Source }
}
if (-not (Test-Path $cf)) {
  Write-Host 'ERROR: cloudflared not found. Install it first: winget install --id Cloudflare.cloudflared' -ForegroundColor Red
  exit 1
}
$logOut = "$env:TEMP\opencode\cloudflared-out.log"
$logErr = "$env:TEMP\opencode\cloudflared-err.log"
Remove-Item $logOut, $logErr -Force -ErrorAction SilentlyContinue
Start-Process $cf -ArgumentList @('tunnel', '--url', 'http://localhost:5000') -RedirectStandardOutput $logOut -RedirectStandardError $logErr -WindowStyle Hidden
$tunnelUrl = $null
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 1
  $content = (Get-Content $logErr -Raw -ErrorAction SilentlyContinue) + (Get-Content $logOut -Raw -ErrorAction SilentlyContinue)
  if ($content -match 'https://[a-z0-9\-]+\.trycloudflare\.com') { $tunnelUrl = $Matches[0]; break }
}
if (-not $tunnelUrl) { Write-Host 'ERROR: tunnel URL not found in cloudflared log.' -ForegroundColor Red; exit 1 }
Set-Content -Path "$env:TEMP\opencode\tunnel-url.txt" -Value $tunnelUrl -Encoding ASCII
Write-Host ("Tunnel: " + $tunnelUrl) -ForegroundColor Green

Write-Host '[4/5] Pointing frontend defaults at the tunnel URL...'
$targets = @('js/account.js', 'js/api.js', 'js/app.js', 'js/catalog.js', 'js/customer-auth.js', 'js/promo-bar.js', 'orders.html')
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
foreach ($t in $targets) {
  $p = Join-Path $root $t
  $txt = [System.IO.File]::ReadAllText($p)
  $txt2 = $txt -replace '(http://localhost:5000|https://[a-z0-9\-]+\.trycloudflare\.com)', $tunnelUrl
  if ($txt2 -ne $txt) {
    [System.IO.File]::WriteAllText($p, $txt2, $utf8NoBom)
    Write-Host ("  updated " + $t)
  }
}

Write-Host '[5/5] Committing + pushing deployment branch (GitHub Pages redeploys)...'
git add js/account.js js/api.js js/app.js js/catalog.js js/customer-auth.js js/promo-bar.js orders.html
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
  git commit -m 'fix(deployment): point frontend API defaults at the current tunnel URL' | Select-Object -Last 1
  git push origin feature/deployment-config | Select-Object -Last 2
  Write-Host 'Pushed. GitHub Pages redeploys in about 1-2 minutes.' -ForegroundColor Green
} else {
  Write-Host 'Frontend already points at this URL - nothing to push.'
}

Write-Host ''
Write-Host '=== LIVE ===' -ForegroundColor Cyan
Write-Host ("Frontend : https://ravindusasanka1.github.io/Supiri.Lk-Ecommerce-website/")
Write-Host ("API      : " + $tunnelUrl)
Write-Host 'Keep this laptop on and these processes running during the presentation.'
Write-Host 'To stop later: run stop-live.bat (or end node/cloudflared in Task Manager).'
