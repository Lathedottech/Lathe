$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'env.ps1')
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
pnpm --filter '@lathe/factory-engine' exec tsx src/main.ts
