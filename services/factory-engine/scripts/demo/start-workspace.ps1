$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'env.ps1')
Set-Location $env:LATHE_REPO_DIR
pnpm --filter '@lathe/workspace' dev --port 3000
