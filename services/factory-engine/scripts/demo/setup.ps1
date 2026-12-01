# One-shot, idempotent demo setup. Creates database lathe_demo, migrates, seeds org, users, project.
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$engineDir = (Resolve-Path (Join-Path $here '..\..')).Path
. "$env:TEMP\f19\pg-env.ps1"   # DB roles and passwords. Never printed.
$env:POSTGRES_DB = 'lathe_demo'
$container = 'lathe-fix-pg'
$owner = $env:LATHE_DB_OWNER_ROLE
$app = $env:LATHE_DB_APP_ROLE

function Invoke-Psql([string]$db, [string]$sql) {
  $out = docker exec $container psql -U postgres -d $db -v ON_ERROR_STOP=1 -tAc $sql 2>&1
  if ($LASTEXITCODE -ne 0) { throw "psql failed: $out" }
  return $out
}

$exists = Invoke-Psql 'postgres' "select 1 from pg_database where datname = 'lathe_demo'"
if (-not $exists) {
  Invoke-Psql 'postgres' "CREATE DATABASE lathe_demo OWNER $owner" | Out-Null
  Invoke-Psql 'postgres' "REVOKE ALL ON DATABASE lathe_demo FROM PUBLIC" | Out-Null
  Invoke-Psql 'postgres' "GRANT CONNECT ON DATABASE lathe_demo TO $app" | Out-Null
  Invoke-Psql 'lathe_demo' "REVOKE ALL ON SCHEMA public FROM PUBLIC" | Out-Null
  Invoke-Psql 'lathe_demo' "GRANT USAGE ON SCHEMA public TO $app" | Out-Null
  Invoke-Psql 'lathe_demo' "ALTER DEFAULT PRIVILEGES FOR ROLE $owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO $app" | Out-Null
  Invoke-Psql 'lathe_demo' "ALTER DEFAULT PRIVILEGES FOR ROLE $owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO $app" | Out-Null
  Write-Host 'created database lathe_demo'
} else {
  Write-Host 'database lathe_demo already exists'
}

$stateDir = Join-Path $env:LOCALAPPDATA 'lathe-demo'
$env:LATHE_DEMO_STATE = Join-Path $stateDir 'state.json'
$env:LATHE_ENGINE_PUBLIC_ORIGIN = 'http://localhost:3000'
if (-not $env:LATHE_DEMO_PASSWORD) {
  $bytes = New-Object byte[] 18
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $env:LATHE_DEMO_PASSWORD = [Convert]::ToBase64String($bytes).Replace('+', 'a').Replace('/', 'b').Replace('=', '')
  if (-not (Test-Path $env:LATHE_DEMO_STATE)) {
    Write-Host "Generated LATHE_DEMO_PASSWORD (shown once, set it in your shell for new-demo-run.ps1): $env:LATHE_DEMO_PASSWORD"
  } else {
    Write-Host 'Demo users already exist; the password is the one printed at first setup.'
  }
}

Push-Location $engineDir
try {
  pnpm exec tsx scripts/demo/setup.ts
  if ($LASTEXITCODE -ne 0) { throw 'setup.ts failed' }
} finally {
  Pop-Location
}
