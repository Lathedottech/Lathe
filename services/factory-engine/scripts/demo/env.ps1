# Dot-source this file: . .\env.ps1. Sets the Engine and Workspace environment for the session.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path
. "$env:TEMP\f19\pg-env.ps1"   # DB roles and passwords. Never printed.
$env:POSTGRES_DB = 'lathe_demo'

$stateDir = Join-Path $env:LOCALAPPDATA 'lathe-demo'
$env:LATHE_DEMO_STATE = Join-Path $stateDir 'state.json'
if (-not (Test-Path $env:LATHE_DEMO_STATE)) { throw 'Run setup.ps1 first (state file missing).' }
$env:LATHE_ENGINE_ORG_IDS = (Get-Content $env:LATHE_DEMO_STATE -Raw | ConvertFrom-Json).orgId

# Session secret persists outside the repo so sign-ins survive an Engine restart.
if (-not $env:BETTER_AUTH_SECRET) {
  $secretFile = Join-Path $stateDir 'auth-secret.txt'
  if (-not (Test-Path $secretFile)) {
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [Convert]::ToBase64String($bytes) | Set-Content -NoNewline $secretFile
  }
  $env:BETTER_AUTH_SECRET = Get-Content $secretFile -Raw
}

function Get-ImageRef([string]$tag, [string]$repoName) {
  $id = docker image inspect $tag --format '{{.Id}}' 2>$null
  if (-not $id -or $LASTEXITCODE -ne 0) { throw "Docker image $tag not found" }
  return "lathe/$repoName@$id"
}
$env:LATHE_SANDBOX_IMAGE = Get-ImageRef 'lathe/sandbox:p4-02' 'sandbox'
$env:LATHE_EGRESS_PROXY_IMAGE = Get-ImageRef 'lathe/egress-proxy:p4-02' 'egress-proxy'

$env:LATHE_KIRO_MODE = 'real'
$env:LATHE_REPO_DIR = $repo
# The Workspace origin proxies /auth and /v1 to the Engine, so the Engine trusts this origin.
$env:LATHE_ENGINE_PUBLIC_ORIGIN = 'http://localhost:3000'
$env:LATHE_ENGINE_HOST = '127.0.0.1'
$env:LATHE_ENGINE_PORT = '4000'
$env:LATHE_GITHUB_REPO = 'Lathedottech/Lathe'
if (-not $env:LATHE_GITHUB_TOKEN) {
  # The Engine refuses to start without a value. Delivery then fails at GitHub with 401.
  $env:LATHE_GITHUB_TOKEN = 'not-set-delivery-will-fail'
  Write-Warning 'LATHE_GITHUB_TOKEN is not set in your environment: runs work, delivery will fail with an authentication error.'
}
# Workspace
$env:LATHE_ENGINE_URL = 'http://127.0.0.1:4000'
# Applications links: the Workspace has no config for them yet (note for B).

