# Starts one demo app's dev server: .\start-apps.ps1 -App support-desk|team-operations [-Prepare]
# -Prepare also runs db:create, migrate and seed (one-shot, idempotent) before starting.
param([Parameter(Mandatory)][ValidateSet('support-desk', 'team-operations')][string]$App, [switch]$Prepare)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path
. "$env:TEMP\f19\pg-env.ps1"   # DB roles and passwords. Never printed.
$env:POSTGRES_DB = 'lathe_demo'   # each app uses its own database <POSTGRES_DB>_<app>
if (-not $env:POSTGRES_HOST) { $env:POSTGRES_HOST = 'localhost' }
$port = @{ 'support-desk' = 3001; 'team-operations' = 3002 }[$App]
$env:LATHE_APP_BASE_URL = "http://localhost:$port"
$stateDir = Join-Path $env:LOCALAPPDATA 'lathe-demo'
New-Item -ItemType Directory -Force $stateDir | Out-Null
# Random per session; users sign in again after a restart.
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$env:BETTER_AUTH_SECRET = [Convert]::ToBase64String($bytes)
# Seed password persists in the user profile (not the repo) so seeded users stay known. Never printed.
$pwFile = Join-Path $stateDir 'apps-password.txt'
if (-not $env:LATHE_TEST_PASSWORD) {
  if (-not (Test-Path $pwFile)) {
    $b = New-Object byte[] 18
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    [Convert]::ToBase64String($b).Replace('+', 'a').Replace('/', 'b').Replace('=', '') | Set-Content -NoNewline $pwFile
  }
  $env:LATHE_TEST_PASSWORD = Get-Content $pwFile -Raw
}
Set-Location $repo
if ($Prepare) {
  foreach ($step in 'db:create', 'migrate', 'seed') {
    pnpm --filter "@lathe/$App" $step
    if ($LASTEXITCODE -ne 0) { throw "$App $step failed" }
  }
}
pnpm --filter "@lathe/$App" dev --port $port
