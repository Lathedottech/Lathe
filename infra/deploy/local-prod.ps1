# Local prod-like run of both apps against the Postgres container (P11-03).
# Run from the repository root. Values come from your shell; this script reads no .env file.
#
# Required variables: POSTGRES_DB, POSTGRES_SUPERUSER, POSTGRES_SUPERUSER_PASSWORD,
# LATHE_DB_OWNER_ROLE, LATHE_DB_OWNER_PASSWORD, LATHE_DB_APP_ROLE, LATHE_DB_APP_PASSWORD,
# BETTER_AUTH_SECRET (32+ characters), LATHE_TEST_PASSWORD (12+ characters).

# Native commands report progress on stderr. Exit codes are checked after each call instead.
$ErrorActionPreference = 'Continue'

$required = @(
  'POSTGRES_DB', 'POSTGRES_SUPERUSER', 'POSTGRES_SUPERUSER_PASSWORD',
  'LATHE_DB_OWNER_ROLE', 'LATHE_DB_OWNER_PASSWORD', 'LATHE_DB_APP_ROLE', 'LATHE_DB_APP_PASSWORD',
  'BETTER_AUTH_SECRET', 'LATHE_TEST_PASSWORD'
)
$missing = $required | Where-Object { -not [Environment]::GetEnvironmentVariable($_) }
if ($missing) { throw "missing environment variables: $($missing -join ', ')" }

$env:POSTGRES_PORT = if ($env:POSTGRES_PORT) { $env:POSTGRES_PORT } else { '5432' }
$env:POSTGRES_HOST = '127.0.0.1'
$compose = 'infra/docker-compose.yml'
$project = 'lathe-p11-local'

# 1. Postgres container, with the owner and app roles created by infra/postgres/init.
docker compose -p $project -f $compose up -d postgres
if ($LASTEXITCODE -ne 0) { throw 'docker compose up failed' }
for ($i = 0; $i -lt 30; $i++) {
  $health = docker inspect -f '{{.State.Health.Status}}' "$project-postgres-1" 2>$null
  if ($health -eq 'healthy') { break }
  Start-Sleep -Seconds 2
}
if ($health -ne 'healthy') { throw "postgres is not healthy: $health" }

$apps = @(
  @{ Name = 'support-desk'; Port = 3101 },
  @{ Name = 'team-operations'; Port = 3102 }
)

foreach ($app in $apps) {
  $dir = "apps/$($app.Name)"
  $env:LATHE_APP_BASE_URL = "http://localhost:$($app.Port)"

  # 2. Database: the superuser creates it (local only; production creates it outside the app).
  pnpm --dir $dir run db:create
  if ($LASTEXITCODE -ne 0) { throw "db:create failed for $($app.Name)" }

  # 3. Migrations as the owner role.
  pnpm --dir $dir run migrate
  if ($LASTEXITCODE -ne 0) { throw "migrate failed for $($app.Name)" }

  # 4. Seed as the app role.
  pnpm --dir $dir run seed
  if ($LASTEXITCODE -ne 0) { throw "seed failed for $($app.Name)" }

  # 5. Production build.
  pnpm --dir $dir run build
  if ($LASTEXITCODE -ne 0) { throw "build failed for $($app.Name)" }

  # 6. Start the production server on its port (logs in the temp folder, not in the repo).
  $log = Join-Path $env:TEMP "lathe-$($app.Name).log"
  # pnpm is a .ps1 shim on Windows, so it runs through cmd.exe.
  $proc = Start-Process -FilePath 'cmd.exe' `
    -ArgumentList @('/c', "pnpm --dir $dir exec next start -p $($app.Port)") `
    -RedirectStandardOutput $log -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
  if (-not $proc) { throw "could not start $($app.Name)" }
  Write-Output "started $($app.Name) on http://localhost:$($app.Port) (pid $($proc.Id), log: $log)"
}
Write-Output 'Both apps started. Run tests/e2e/deploy-smoke/smoke.mjs next.'
